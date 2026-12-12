//! Resume text pipeline ported from the Python `profile/` package:
//! section parsing, skill extraction, role inference, seniority
//! inference. PDF text extraction stays in Python (pdfplumber) behind
//! the bridge; this crate consumes extracted text. Golden fixtures in
//! `tests/fixtures/resume.json` were frozen from Python output.

use serde_json::{json, Map, Value};
use std::collections::HashSet;

const SECTION_PATTERNS: &[(&str, &[&str])] = &[
    ("summary", &["summary", "professional summary", "profile"]),
    ("skills", &["skills", "technical skills", "core competencies"]),
    ("experience", &["experience", "work experience", "employment"]),
    ("projects", &["projects", "personal projects", "academic projects"]),
    ("education", &["education", "academic background"]),
    ("certifications", &["certifications", "licenses"]),
];

fn heading_matches(compact: &str, pattern: &str) -> bool {
    if compact == pattern {
        return true;
    }
    let Some(rest) = compact.strip_prefix(pattern) else {
        return false;
    };
    let rest = rest.trim();
    // Optional parenthetical suffix (dates) and/or trailing colon.
    let rest = rest.strip_suffix(':').unwrap_or(rest).trim_end();
    rest.starts_with('(') && rest.ends_with(')')
}

fn match_heading(compact: &str) -> Option<&'static str> {
    for (section, patterns) in SECTION_PATTERNS {
        if patterns.iter().any(|pattern| heading_matches(compact, pattern)) {
            return Some(section);
        }
    }
    None
}

/// Split resume text into named sections (patterns order, empties dropped).
pub fn parse_sections(text: &str) -> Vec<(String, String)> {
    let mut buckets: Vec<(String, Vec<String>)> = SECTION_PATTERNS
        .iter()
        .map(|(name, _)| ((*name).to_owned(), Vec::new()))
        .collect();
    let mut current = "summary".to_owned();

    for raw_line in text.lines() {
        let line = raw_line.trim();
        if line.is_empty() {
            continue;
        }
        let normalized = line.to_lowercase().trim_matches(':').to_owned();
        let compact = caliber_taxonomy::normalize_text(&normalized);
        if let Some(found) = match_heading(&compact) {
            current = found.to_owned();
            continue;
        }
        if let Some((_, lines)) = buckets.iter_mut().find(|(name, _)| name == &current) {
            lines.push(line.to_owned());
        }
    }

    buckets
        .into_iter()
        .filter(|(_, lines)| !lines.is_empty())
        .map(|(name, lines)| (name, lines.join("\n").trim().to_owned()))
        .collect()
}

fn section_text<'a>(sections: &'a [(String, String)], name: &str) -> Option<&'a str> {
    sections
        .iter()
        .find(|(key, _)| key == name)
        .map(|(_, value)| value.as_str())
}

pub fn extract_skills(sections: &[(String, String)]) -> Vec<String> {
    let mut parts: Vec<&str> = Vec::new();
    for name in ["skills", "projects", "experience", "summary"] {
        if let Some(text) = section_text(sections, name) {
            parts.push(text);
        }
    }
    caliber_taxonomy::extract_skills(&parts.join("\n"))
}

fn round3_half_even(value: f64) -> f64 {
    let scaled = value * 1000.0;
    let floor = scaled.floor();
    let fraction = scaled - floor;
    let rounded = if fraction > 0.5 {
        floor + 1.0
    } else if fraction < 0.5 {
        floor
    } else if (floor as i64) % 2 == 0 {
        floor
    } else {
        floor + 1.0
    };
    rounded / 1000.0
}

fn bump(scores: &mut Vec<(String, i64)>, role: &str, amount: i64) {
    if let Some(entry) = scores.iter_mut().find(|(name, _)| name == role) {
        entry.1 += amount;
    } else {
        scores.push((role.to_owned(), amount));
    }
}

/// (role, confidence) pairs; empty when there is no evidence.
pub fn infer_roles(sections: &[(String, String)], skills: &[String]) -> Vec<(String, f64)> {
    let joined = sections
        .iter()
        .map(|(_, value)| value.as_str())
        .collect::<Vec<_>>()
        .join("\n");
    let normalized = caliber_taxonomy::normalize_text(&joined);

    let mut hits: Vec<String> = caliber_taxonomy::role_candidates()
        .iter()
        .filter(|(_, candidates)| {
            candidates
                .iter()
                .any(|candidate| caliber_taxonomy::contains_bounded(&normalized, candidate))
        })
        .map(|(role, _)| role.clone())
        .collect();
    hits.sort();
    hits.dedup();

    let mut scores: Vec<(String, i64)> = Vec::new();
    for role in &hits {
        bump(&mut scores, role, 3);
    }

    let skill_set: HashSet<String> =
        skills.iter().map(|skill| skill.to_lowercase()).collect();
    let has_any = |candidates: &[&str]| {
        candidates
            .iter()
            .any(|candidate| skill_set.contains(*candidate))
    };
    if has_any(&["react", "javascript", "typescript"]) {
        bump(&mut scores, "Frontend Developer", 2);
    }
    if has_any(&["django", "fastapi", "flask", "postgresql", "sql"]) {
        bump(&mut scores, "Backend Developer", 2);
    }
    if has_any(&["pytorch", "tensorflow", "scikit-learn", "nlp", "computer vision", "llm"]) {
        bump(&mut scores, "Machine Learning Engineer", 3);
    }
    if has_any(&["pandas", "sql", "numpy"]) {
        bump(&mut scores, "Data Analyst", 1);
        bump(&mut scores, "Data Scientist", 1);
    }
    if has_any(&["docker", "kubernetes", "aws"]) {
        bump(&mut scores, "DevOps Engineer", 2);
    }

    if scores.is_empty() {
        return Vec::new();
    }

    let total: i64 = scores.iter().map(|(_, score)| *score).sum();
    // Stable sort: ties keep first-encounter order (Python Counter).
    scores.sort_by(|left, right| right.1.cmp(&left.1));
    scores
        .into_iter()
        .take(4)
        .map(|(role, score)| (role, round3_half_even(score as f64 / total as f64)))
        .collect()
}

fn extract_years(text: &str) -> Option<i64> {
    // Python: (\d+)\+?\s+years — plural form with required whitespace.
    let chars: Vec<char> = text.chars().collect();
    let mut index = 0;
    while index < chars.len() {
        if !chars[index].is_ascii_digit() {
            index += 1;
            continue;
        }
        let start = index;
        while index < chars.len() && chars[index].is_ascii_digit() {
            index += 1;
        }
        let value: i64 = chars[start..index].iter().collect::<String>().parse().ok()?;
        let mut cursor = index;
        if cursor < chars.len() && chars[cursor] == '+' {
            cursor += 1;
        }
        let ws_start = cursor;
        while cursor < chars.len() && chars[cursor].is_whitespace() {
            cursor += 1;
        }
        if cursor > ws_start {
            let rest: String = chars[cursor..].iter().collect();
            if rest.starts_with("years") {
                return Some(value);
            }
        }
        index = cursor.max(index);
    }
    None
}

pub fn infer_seniority(sections: &[(String, String)]) -> String {
    let joined = sections
        .iter()
        .map(|(_, value)| value.as_str())
        .collect::<Vec<_>>()
        .join("\n")
        .to_lowercase();

    let internship_hit = ["intern", "internship", "interns", "internships", "trainee", "trainees"]
        .iter()
        .any(|word| caliber_taxonomy::contains_bounded(&joined, word));
    if internship_hit {
        return "internship".to_owned();
    }

    let taxonomy: std::collections::HashMap<String, Vec<String>> =
        caliber_taxonomy::seniority_taxonomy()
            .iter()
            .map(|(level, keywords)| (level.clone(), keywords.clone()))
            .collect();
    for level in ["senior", "mid", "junior", "entry"] {
        if let Some(keywords) = taxonomy.get(level) {
            if keywords
                .iter()
                .any(|keyword| caliber_taxonomy::contains_bounded(&joined, &keyword.to_lowercase()))
            {
                return level.to_owned();
            }
        }
    }

    if let Some(years) = extract_years(&joined) {
        return match years {
            0..=1 => "entry",
            2 => "junior",
            3..=5 => "mid",
            _ => "senior",
        }
        .to_owned();
    }

    "unknown".to_owned()
}

/// Full bridge `analyze_resume` output for already-extracted text.
pub fn analyze_text(text: &str, user_id: &str) -> Value {
    let sections = parse_sections(text);
    let skills = extract_skills(&sections);
    let roles = infer_roles(&sections, &skills);
    let seniority = infer_seniority(&sections);
    let preview: String = text.chars().take(1000).collect();

    let role_names: Vec<String> = roles.iter().map(|(role, _)| role.clone()).collect();
    // Python map_roles_to_families: sorted unique, "Unknown" when unmapped.
    let mut families: Vec<String> = role_names
        .iter()
        .map(|role| {
            caliber_taxonomy::role_families()
                .get(role)
                .cloned()
                .unwrap_or_else(|| "Unknown".to_owned())
        })
        .collect();
    families.sort();
    families.dedup();

    let mut sections_obj = Map::new();
    for (name, value) in &sections {
        sections_obj.insert(name.clone(), json!(value));
    }

    json!({
        "parsed_resume": {
            "skills": skills,
            "inferred_roles": roles.iter().map(|(role, confidence)| json!({"role": role, "confidence": confidence})).collect::<Vec<_>>(),
            "seniority": seniority,
            "sections": Value::Object(sections_obj),
            "extracted_text_preview": preview,
        },
        "user_profile": {
            "user_id": user_id,
            "preferred_roles": role_names,
            "preferred_role_families": families,
            "skills": skills,
            "preferred_locations": [],
            "remote_preferences": [],
            "employment_types": [],
            "seniority": seniority,
            "resume_text": preview,
            "behavior_weights": {"role_family_weights": {}, "skill_weights": {}},
        },
    })
}
