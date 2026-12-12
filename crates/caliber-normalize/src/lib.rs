//! Job normalization ported from `jobNormalizationService.js`.
//!
//! Behaviour parity with the JS implementation is the contract (golden
//! fixtures in `tests/golden.rs` were frozen from JS output). Deliberate
//! JS flaws that were fixed before the port (seniority word boundaries,
//! Indian salary grouping, safe URLs) are part of the frozen behaviour.

use chrono::{DateTime, Months, NaiveDate, NaiveDateTime, TimeZone, Utc};
use serde_json::{json, Map, Value};
use sha1::{Digest, Sha1};
use std::collections::{HashMap, HashSet};

pub fn normalize_text(value: &str) -> String {
    value
        .to_lowercase()
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ")
}

fn is_word_char(ch: char) -> bool {
    ch.is_alphanumeric() || ch == '_'
}

/// `(?<!\w)needle(?!\w)` containment on already-normalized text.
pub fn contains_bounded(haystack: &str, needle: &str) -> bool {
    if needle.is_empty() || needle.len() > haystack.len() {
        return false;
    }
    let hay: Vec<char> = haystack.chars().collect();
    let nee: Vec<char> = needle.chars().collect();
    if nee.is_empty() || nee.len() > hay.len() {
        return false;
    }
    for start in 0..=hay.len() - nee.len() {
        if hay[start..start + nee.len()] != nee[..] {
            continue;
        }
        let before_ok = start == 0 || !is_word_char(hay[start - 1]);
        let after_index = start + nee.len();
        let after_ok = after_index >= hay.len() || !is_word_char(hay[after_index]);
        if before_ok && after_ok {
            return true;
        }
    }
    false
}

pub fn extract_skills(text: &str) -> Vec<String> {
    let normalized = normalize_text(text);
    let mut found: HashSet<String> = HashSet::new();
    for (alias, canonical) in caliber_taxonomy::skill_aliases() {
        if contains_bounded(&normalized, &alias) {
            found.insert(canonical);
        }
    }
    let mut result: Vec<String> = found.into_iter().collect();
    result.sort();
    result
}

fn bump(scores: &mut Vec<(String, i64)>, role: &str, amount: i64) {
    if let Some(entry) = scores.iter_mut().find(|(name, _)| name == role) {
        entry.1 += amount;
    } else {
        scores.push((role.to_owned(), amount));
    }
}

pub fn infer_roles(text: &str, skills: &[String]) -> Vec<String> {
    let normalized = normalize_text(text);
    let mut scores: Vec<(String, i64)> = Vec::new();

    for (role, candidates) in caliber_taxonomy::role_candidates() {
        if candidates.iter().any(|c| contains_bounded(&normalized, c)) {
            bump(&mut scores, &role, 3);
        }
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
    if has_any(&[
        "pytorch",
        "tensorflow",
        "scikit-learn",
        "nlp",
        "computer vision",
        "llm",
    ]) {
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
        scores.push(("Software Engineer".to_owned(), 1));
    }

    // Stable sort: ties keep insertion order, matching the JS Map order.
    scores.sort_by(|left, right| right.1.cmp(&left.1));
    scores
        .into_iter()
        .map(|(role, _)| role)
        .take(4)
        .collect()
}

pub fn infer_employment_type(title: &str, description: &str) -> String {
    let text = normalize_text(&format!("{title} {description}"));
    const KEYWORDS: [(&str, &[&str]); 4] = [
        ("internship", &["intern", "internship", "trainee"]),
        ("full_time", &["full time", "full-time", "permanent"]),
        ("part_time", &["part time", "part-time"]),
        ("contract", &["contract", "contractor", "freelance"]),
    ];
    for (employment_type, keywords) in KEYWORDS {
        if keywords.iter().any(|keyword| text.contains(keyword)) {
            return employment_type.to_owned();
        }
    }
    "unknown".to_owned()
}

pub fn infer_seniority(title: &str, experience_required: &str, description: &str) -> String {
    let text = normalize_text(&format!("{title} {experience_required} {description}"));

    // Word boundaries keep "international" from reading as an internship.
    let internship_hit = contains_bounded(&text, "intern")
        || contains_bounded(&text, "internship")
        || contains_bounded(&text, "interns")
        || contains_bounded(&text, "internships")
        || contains_bounded(&text, "trainee")
        || contains_bounded(&text, "trainees");
    if internship_hit {
        return "internship".to_owned();
    }

    let taxonomy: HashMap<String, Vec<String>> = caliber_taxonomy::seniority_taxonomy()
        .iter()
        .map(|(level, keywords)| (level.clone(), keywords.clone()))
        .collect();

    for level in ["senior", "mid", "junior", "entry"] {
        if let Some(keywords) = taxonomy.get(level) {
            if keywords
                .iter()
                .any(|keyword| contains_bounded(&text, &keyword.to_lowercase()))
            {
                return level.to_owned();
            }
        }
    }

    if let Some(years) = extract_years(&text) {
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

fn extract_years(text: &str) -> Option<i64> {
    // JS: /(\d+)\+?\s*(?:years?|yrs?)/i on normalized text.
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
        while cursor < chars.len() && chars[cursor] == ' ' {
            cursor += 1;
        }
        let rest: String = chars[cursor..].iter().collect();
        if rest.starts_with("year") || rest.starts_with("yr") {
            return Some(value);
        }
        index = cursor.max(index);
    }
    None
}

pub fn infer_remote_type(location: &str, title: &str, description: &str) -> String {
    let text = normalize_text(&format!("{location} {title} {description}"));
    if text.contains("hybrid") {
        return "hybrid".to_owned();
    }
    if text.contains("remote") || text.contains("work from home") {
        return "remote".to_owned();
    }
    if !normalize_text(location).is_empty() {
        return "onsite".to_owned();
    }
    "unknown".to_owned()
}

fn subtract_time(
    date: DateTime<Utc>,
    amount: i64,
    unit: &str,
) -> DateTime<Utc> {
    match unit {
        "minute" => date - chrono::Duration::minutes(amount),
        "hour" => date - chrono::Duration::hours(amount),
        "day" => date - chrono::Duration::days(amount),
        "week" => date - chrono::Duration::weeks(amount),
        "month" => date
            .checked_sub_months(Months::new(amount as u32))
            .unwrap_or(date),
        // Calendar years are twelve calendar months (JS setFullYear).
        "year" => date
            .checked_sub_months(Months::new((amount * 12) as u32))
            .unwrap_or(date),
        _ => date,
    }
}

fn parse_direct_date(value: &str) -> Option<DateTime<Utc>> {
    if let Ok(parsed) = DateTime::parse_from_rfc3339(value) {
        return Some(parsed.with_timezone(&Utc));
    }
    for format in [
        "%Y-%m-%dT%H:%M:%S%.f",
        "%Y-%m-%dT%H:%M:%S",
        "%Y-%m-%d %H:%M:%S%.f",
        "%Y-%m-%d %H:%M:%S",
    ] {
        if let Ok(naive) = NaiveDateTime::parse_from_str(value, format) {
            return Some(Utc.from_utc_datetime(&naive));
        }
    }
    if let Ok(day) = NaiveDate::parse_from_str(value, "%Y-%m-%d") {
        let midnight = day.and_hms_opt(0, 0, 0)?;
        return Some(Utc.from_utc_datetime(&midnight));
    }
    None
}

pub fn parse_posted_at(time_posted: &str, fallback: DateTime<Utc>) -> DateTime<Utc> {
    if time_posted.is_empty() {
        return fallback;
    }
    if let Some(direct) = parse_direct_date(time_posted) {
        return direct;
    }

    let normalized = normalize_text(time_posted);
    if normalized.is_empty() || normalized == "recently" {
        return fallback;
    }
    if normalized.contains("just now") || normalized.contains("today") {
        return fallback;
    }
    if normalized.contains("yesterday") {
        return subtract_time(fallback, 1, "day");
    }

    // (\d+)\s*(minute|hour|day|week|month|year)s?\s*ago
    let chars: Vec<char> = normalized.chars().collect();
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
        let amount: i64 = match chars[start..index].iter().collect::<String>().parse() {
            Ok(value) => value,
            Err(_) => continue,
        };
        let mut cursor = index;
        while cursor < chars.len() && chars[cursor] == ' ' {
            cursor += 1;
        }
        let rest: String = chars[cursor..].iter().collect();
        for unit in ["minute", "hour", "day", "week", "month", "year"] {
            if let Some(after) = rest.strip_prefix(unit) {
                let mut tail = after;
                if let Some(stripped) = tail.strip_prefix('s') {
                    tail = stripped;
                }
                let tail = tail.trim_start();
                if tail.starts_with("ago") {
                    return subtract_time(fallback, amount, unit);
                }
            }
        }
        index = cursor;
    }
    fallback
}

pub fn parse_salary(salary_text: &str) -> (Option<i64>, Option<i64>) {
    let normalized = normalize_text(salary_text);
    if normalized.is_empty() || normalized.contains("not disclosed") {
        return (None, None);
    }

    // Strip Indian-style grouping first so "6,00,000" reads as 600000.
    let compact: String = normalized.chars().filter(|ch| *ch != ',').collect();
    let uses_lakhs = normalized.contains("lpa")
        || normalized.contains("lac")
        || normalized.contains("lakh");

    let chars: Vec<char> = compact.chars().collect();
    let mut values: Vec<i64> = Vec::new();
    let mut index = 0;
    while index < chars.len() {
        if !chars[index].is_ascii_digit() {
            index += 1;
            continue;
        }
        let start = index;
        while index < chars.len() && (chars[index].is_ascii_digit() || chars[index] == '.') {
            index += 1;
        }
        let raw: String = chars[start..index].iter().collect();
        let parsed: f64 = match raw.parse() {
            Ok(value) => value,
            Err(_) => continue,
        };
        // Optional k multiplier: \s*k\b after the number.
        let mut cursor = index;
        while cursor < chars.len() && chars[cursor] == ' ' {
            cursor += 1;
        }
        let mut has_k = false;
        if cursor < chars.len() && chars[cursor] == 'k' {
            let after_ok = cursor + 1 >= chars.len() || !is_word_char(chars[cursor + 1]);
            if after_ok {
                has_k = true;
            }
        }
        let value = if uses_lakhs {
            (parsed * 100000.0).round() as i64
        } else if has_k {
            (parsed * 1000.0).round() as i64
        } else {
            parsed.round() as i64
        };
        values.push(value);
    }

    if values.is_empty() {
        return (None, None);
    }
    let min = values.iter().min().copied();
    let max = values.iter().max().copied();
    (min, max)
}

const INDIAN_CITIES: &[&str] = &[
    "bengaluru",
    "bangalore",
    "mumbai",
    "pune",
    "hyderabad",
    "delhi",
    "new delhi",
    "gurgaon",
    "gurugram",
    "noida",
    "chennai",
    "kolkata",
    "ahmedabad",
    "remote",
];

fn title_case(value: &str) -> String {
    value
        .split_whitespace()
        .map(|part| {
            let lower = part.to_lowercase();
            let mut chars = lower.chars();
            match chars.next() {
                Some(first) => first.to_uppercase().collect::<String>() + chars.as_str(),
                None => String::new(),
            }
        })
        .collect::<Vec<_>>()
        .join(" ")
}

pub fn extract_location(location: &str) -> (Option<String>, Option<String>) {
    let normalized = normalize_text(location);
    if normalized.is_empty() {
        return (None, None);
    }

    let parts: Vec<&str> = location
        .split([',', '/', '|'])
        .map(|part| part.trim())
        .filter(|part| !part.is_empty())
        .collect();
    let city_part = parts.iter().find(|part| {
        let lower = part.to_lowercase();
        !(lower.contains("remote")
            || lower.contains("hybrid")
            || lower.contains("onsite")
            || lower.contains("work from home"))
    });

    match city_part {
        None => (None, if normalized.contains("india") { Some("India".to_owned()) } else { None }),
        Some(part) => {
            let country = if normalized.contains("india")
                || INDIAN_CITIES.contains(&part.to_lowercase().as_str())
            {
                Some("India".to_owned())
            } else {
                None
            };
            (Some(title_case(part)), country)
        }
    }
}

pub fn canonical_job_id(title: &str, company: &str, location_city: Option<&str>) -> String {
    let joined = format!(
        "{}|{}|{}",
        normalize_text(title),
        normalize_text(company),
        normalize_text(location_city.unwrap_or(""))
    );
    let mut hasher = Sha1::new();
    hasher.update(joined.as_bytes());
    format!("{:x}", hasher.finalize())
}

pub fn is_safe_job_url(value: &str) -> bool {
    let trimmed = value.trim();
    let lower = trimmed.to_lowercase();
    let Some(rest) = lower.strip_prefix("https://") else {
        return false;
    };
    let authority = rest
        .split(['/', '?', '#'])
        .next()
        .unwrap_or("");
    let host_port = authority.rsplit('@').next().unwrap_or(authority);
    let host = host_port.split(':').next().unwrap_or(host_port);
    ["linkedin.com", "naukri.com"]
        .iter()
        .any(|allowed| host == *allowed || host.ends_with(&format!(".{allowed}")))
}

fn string_field<'a>(job: &'a Value, snake: &str, camel: &str) -> Option<&'a str> {
    job.get(snake)
        .or_else(|| job.get(camel))
        .and_then(Value::as_str)
}

fn trimmed_or<'a>(value: Option<&'a str>, fallback: &'a str) -> String {
    match value {
        Some(text) => text.trim().to_owned(),
        None => fallback.to_owned(),
    }
}

fn parse_js_int(value: Option<&Value>) -> i64 {
    match value {
        Some(Value::Number(number)) => number.as_i64().unwrap_or(number.as_f64().map(|n| n as i64).unwrap_or(0)),
        Some(Value::String(text)) => {
            let trimmed = text.trim_start();
            let mut sign = 1i64;
            let mut rest = trimmed;
            if let Some(stripped) = rest.strip_prefix('-') {
                sign = -1;
                rest = stripped;
            } else if let Some(stripped) = rest.strip_prefix('+') {
                rest = stripped;
            }
            let digits: String = rest.chars().take_while(|ch| ch.is_ascii_digit()).collect();
            if digits.is_empty() {
                0
            } else {
                sign * digits.parse::<i64>().unwrap_or(0)
            }
        }
        _ => 0,
    }
}

fn iso(value: DateTime<Utc>) -> String {
    value.to_rfc3339_opts(chrono::SecondsFormat::Millis, true)
}

/// Normalize one scraped snake_case job into the camelCase Mongo document
/// shape produced by `jobNormalizationService.normalizeScrapedJob`.
pub fn normalize_scraped_job(job: &Value, source: &str, now: DateTime<Utc>) -> Value {
    let title = trimmed_or(
        string_field(job, "job_title", "title"),
        "No Title",
    );
    let company = trimmed_or(
        string_field(job, "company_name", "company"),
        "No Company",
    );
    let description = trimmed_or(string_field(job, "description", "description"), "");
    let location = trimmed_or(
        string_field(job, "job_location", "location"),
        "Remote/Not Specified",
    );
    let salary = trimmed_or(string_field(job, "salary", "salary"), "Not Disclosed");
    let experience_required = trimmed_or(
        string_field(job, "experience_required", "experience"),
        "",
    );
    let time_posted = trimmed_or(string_field(job, "time_posted", "timePosted"), "Recently");

    let combined = format!("{title}\n{description}");
    let skills = extract_skills(&combined);
    let inferred_roles = infer_roles(&combined, &skills);
    let role_family = caliber_taxonomy::role_families_for_roles(&inferred_roles)
        .into_iter()
        .next()
        .unwrap_or_else(|| "Unknown".to_owned());
    let (location_city, location_country) = extract_location(&location);
    let remote_type = infer_remote_type(&location, &title, &description);
    let employment_type = infer_employment_type(&title, &description);
    let seniority = infer_seniority(&title, &experience_required, &description);
    let posted_at = parse_posted_at(&time_posted, now);
    let (salary_min, salary_max) = parse_salary(&salary);
    let canonical = canonical_job_id(&title, &company, location_city.as_deref());

    let raw_job_id = string_field(job, "job_id", "jobId")
        .map(|value| value.trim().to_owned())
        .filter(|value| !value.is_empty());
    let job_id = raw_job_id.unwrap_or_else(|| canonical[..16].to_owned());

    let raw_url = trimmed_or(string_field(job, "job_link", "jobUrl"), "");
    let job_url = if is_safe_job_url(&raw_url) { raw_url } else { String::new() };

    let mut out = Map::new();
    out.insert("jobId".into(), json!(job_id));
    out.insert("title".into(), json!(title));
    out.insert("normalizedTitle".into(), json!(normalize_text(&title)));
    out.insert("company".into(), json!(company));
    out.insert("timePosted".into(), json!(time_posted));
    out.insert(
        "numApplicants".into(),
        json!(parse_js_int(job.get("num_applicants"))),
    );
    out.insert("jobUrl".into(), json!(job_url));
    out.insert("location".into(), json!(location));
    out.insert("locationCity".into(), json!(location_city));
    out.insert("locationCountry".into(), json!(location_country));
    out.insert("salary".into(), json!(salary));
    out.insert("salaryMin".into(), json!(salary_min));
    out.insert("salaryMax".into(), json!(salary_max));
    out.insert("source".into(), json!(source));
    out.insert("remoteType".into(), json!(remote_type));
    out.insert("employmentType".into(), json!(employment_type));
    out.insert("seniority".into(), json!(seniority));
    out.insert("roleFamily".into(), json!(role_family));
    out.insert("skills".into(), json!(skills));
    out.insert("experienceRequired".into(), json!(experience_required));
    out.insert("description".into(), json!(description));
    out.insert("postedAt".into(), json!(iso(posted_at)));
    out.insert("canonicalJobId".into(), json!(canonical));
    out.insert("scrapedAt".into(), json!(iso(now)));
    out.insert("isActive".into(), json!(true));
    Value::Object(out)
}

/// Convert a camelCase job document into the snake_case recommendation
/// wire shape (`jobNormalizationService.toRecommendationJob`).
pub fn to_recommendation_job(job: &Value) -> Value {
    let get_str = |key: &str| job.get(key).and_then(Value::as_str).map(ToOwned::to_owned);
    let posted_at = job
        .get("postedAt")
        .or_else(|| job.get("scrapedAt"))
        .cloned()
        .unwrap_or(Value::Null);
    let mut out = Map::new();
    out.insert(
        "job_id".into(),
        json!(job.get("_id").map(|v| match v {
            Value::String(s) => s.clone(),
            other => other.to_string(),
        })),
    );
    out.insert("title".into(), json!(get_str("title")));
    out.insert(
        "role_family".into(),
        json!(get_str("roleFamily").unwrap_or_else(|| "Unknown".to_owned())),
    );
    out.insert("company".into(), json!(get_str("company")));
    out.insert("location_city".into(), json!(get_str("locationCity")));
    out.insert("location_country".into(), json!(get_str("locationCountry")));
    out.insert(
        "remote_type".into(),
        json!(get_str("remoteType").unwrap_or_else(|| "unknown".to_owned())),
    );
    out.insert(
        "employment_type".into(),
        json!(get_str("employmentType").unwrap_or_else(|| "unknown".to_owned())),
    );
    out.insert(
        "seniority".into(),
        json!(get_str("seniority").unwrap_or_else(|| "unknown".to_owned())),
    );
    out.insert(
        "skills".into(),
        job.get("skills").cloned().unwrap_or_else(|| json!([])),
    );
    out.insert(
        "description".into(),
        json!(get_str("description").unwrap_or_default()),
    );
    out.insert("posted_at".into(), posted_at);
    out.insert(
        "source".into(),
        json!(get_str("source").unwrap_or_else(|| "unknown".to_owned())),
    );
    out.insert("salary_min".into(), job.get("salaryMin").cloned().unwrap_or(Value::Null));
    out.insert("salary_max".into(), job.get("salaryMax").cloned().unwrap_or(Value::Null));
    out.insert(
        "is_active".into(),
        json!(job.get("isActive").and_then(Value::as_bool).unwrap_or(true)),
    );
    out.insert(
        "canonical_job_id".into(),
        json!(get_str("canonicalJobId")),
    );
    Value::Object(out)
}
