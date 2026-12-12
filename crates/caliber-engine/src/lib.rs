//! Recommendation engine ported from the Python `recommendation_engine`
//! package (candidates -> features -> weighted scoring -> explain ->
//! dedup -> diversity). Golden fixtures frozen from Python output live
//! in `tests/fixtures/recommend.json`.

use chrono::{DateTime, NaiveDateTime, TimeZone, Utc};
use serde_json::{json, Map, Value};
use std::collections::{HashMap, HashSet};

pub const SENIORITIES: &[&str] = &["internship", "entry", "junior", "mid", "senior", "unknown"];
pub const REMOTE_TYPES: &[&str] = &["remote", "hybrid", "onsite", "unknown"];
pub const EMPLOYMENT_TYPES: &[&str] = &["internship", "full_time", "part_time", "contract", "unknown"];

#[derive(Clone, Debug)]
pub struct Job {
    pub raw: Value,
    pub job_id: String,
    pub title: String,
    pub role_family: String,
    pub company: String,
    pub location_city: Option<String>,
    pub remote_type: String,
    pub employment_type: String,
    pub seniority: String,
    pub skills: Vec<String>,
    pub posted_at: Option<DateTime<Utc>>,
    pub source: String,
    pub is_active: bool,
    pub canonical_job_id: Option<String>,
}

#[derive(Clone, Debug, Default)]
pub struct BehaviorWeights {
    pub role_family_weights: HashMap<String, f64>,
    pub skill_weights: HashMap<String, f64>,
}

#[derive(Clone, Debug)]
pub struct UserProfile {
    pub user_id: String,
    pub preferred_roles: Vec<String>,
    pub preferred_role_families: Vec<String>,
    pub skills: Vec<String>,
    pub preferred_locations: Vec<String>,
    pub remote_preferences: Vec<String>,
    pub employment_types: Vec<String>,
    pub seniority: String,
    pub behavior_weights: BehaviorWeights,
}

fn req_str(obj: &Value, key: &str) -> Result<String, String> {
    obj.get(key)
        .and_then(Value::as_str)
        .map(ToOwned::to_owned)
        .ok_or_else(|| format!("missing or non-string field: {key}"))
}

fn opt_str(obj: &Value, key: &str, fallback: &str) -> String {
    obj.get(key)
        .and_then(Value::as_str)
        .unwrap_or(fallback)
        .to_owned()
}

fn opt_string_list(obj: &Value, key: &str) -> Result<Vec<String>, String> {
    match obj.get(key) {
        None | Some(Value::Null) => Ok(Vec::new()),
        Some(Value::Array(items)) => {
            let mut result = Vec::new();
            for item in items {
                match item.as_str() {
                    Some(text) => result.push(text.to_owned()),
                    None => return Err(format!("field {key} must contain strings")),
                }
            }
            Ok(result)
        }
        Some(_) => Err(format!("field {key} must be an array")),
    }
}

fn parse_posted_at(value: &Value) -> Result<Option<DateTime<Utc>>, String> {
    match value {
        Value::Null => Ok(None),
        Value::String(text) => {
            if let Ok(parsed) = DateTime::parse_from_rfc3339(text) {
                return Ok(Some(parsed.with_timezone(&Utc)));
            }
            for format in ["%Y-%m-%dT%H:%M:%S%.f", "%Y-%m-%dT%H:%M:%S", "%Y-%m-%d %H:%M:%S%.f", "%Y-%m-%d %H:%M:%S"] {
                if let Ok(naive) = NaiveDateTime::parse_from_str(text, format) {
                    return Ok(Some(Utc.from_utc_datetime(&naive)));
                }
            }
            Err(format!("invalid posted_at timestamp: {text}"))
        }
        _ => Err("posted_at must be a string or null".to_owned()),
    }
}

fn check_enum(value: &str, allowed: &[&str], field: &str) -> Result<String, String> {
    if allowed.contains(&value) {
        Ok(value.to_owned())
    } else {
        Err(format!("invalid {field}: {value}"))
    }
}

pub fn parse_job(value: &Value) -> Result<Job, String> {
    let remote_type = check_enum(&opt_str(value, "remote_type", "unknown"), REMOTE_TYPES, "remote_type")?;
    let employment_type = check_enum(
        &opt_str(value, "employment_type", "unknown"),
        EMPLOYMENT_TYPES,
        "employment_type",
    )?;
    let seniority = check_enum(&opt_str(value, "seniority", "unknown"), SENIORITIES, "seniority")?;
    let posted_at = match value.get("posted_at") {
        Some(raw) => parse_posted_at(raw)?,
        None => None,
    };
    Ok(Job {
        raw: value.clone(),
        job_id: req_str(value, "job_id")?,
        title: req_str(value, "title")?,
        role_family: opt_str(value, "role_family", "Unknown"),
        company: req_str(value, "company")?,
        location_city: value.get("location_city").and_then(Value::as_str).map(ToOwned::to_owned),
        remote_type,
        employment_type,
        seniority,
        skills: opt_string_list(value, "skills")?,
        posted_at,
        source: opt_str(value, "source", "unknown"),
        is_active: value.get("is_active").and_then(Value::as_bool).unwrap_or(true),
        canonical_job_id: value
            .get("canonical_job_id")
            .and_then(Value::as_str)
            .map(ToOwned::to_owned),
    })
}

pub fn parse_user(value: &Value) -> Result<UserProfile, String> {
    let weights = value.get("behavior_weights").cloned().unwrap_or(Value::Null);
    let weight_map = |key: &str| -> Result<HashMap<String, f64>, String> {
        match weights.get(key) {
            None | Some(Value::Null) => Ok(HashMap::new()),
            Some(Value::Object(map)) => {
                let mut result = HashMap::new();
                for (name, weight) in map {
                    match weight.as_f64() {
                        Some(number) => {
                            result.insert(name.clone(), number);
                        }
                        None => return Err(format!("behavior weight {name} must be a number")),
                    }
                }
                Ok(result)
            }
            Some(_) => Err(format!("behavior_weights.{key} must be an object")),
        }
    };

    let remote_preferences = opt_string_list(value, "remote_preferences")?;
    for item in &remote_preferences {
        check_enum(item, REMOTE_TYPES, "remote_preferences")?;
    }
    let employment_types = opt_string_list(value, "employment_types")?;
    for item in &employment_types {
        check_enum(item, EMPLOYMENT_TYPES, "employment_types")?;
    }

    Ok(UserProfile {
        user_id: req_str(value, "user_id")?,
        preferred_roles: opt_string_list(value, "preferred_roles")?,
        preferred_role_families: opt_string_list(value, "preferred_role_families")?,
        skills: opt_string_list(value, "skills")?,
        preferred_locations: opt_string_list(value, "preferred_locations")?,
        remote_preferences,
        employment_types,
        seniority: check_enum(&opt_str(value, "seniority", "unknown"), SENIORITIES, "seniority")?,
        behavior_weights: BehaviorWeights {
            role_family_weights: weight_map("role_family_weights")?,
            skill_weights: weight_map("skill_weights")?,
        },
    })
}

pub fn weighted_overlap(
    left: &[String],
    right: &[String],
    weights: Option<&HashMap<String, f64>>,
) -> f64 {
    if right.is_empty() {
        return 0.0;
    }
    let left_lower: HashSet<String> = left.iter().map(|item| item.to_lowercase()).collect();
    let mut right_unique: Vec<String> = Vec::new();
    for item in right {
        let lowered = item.to_lowercase();
        if !right_unique.contains(&lowered) {
            right_unique.push(lowered);
        }
    }
    // Python lowercases weight keys inside weighted_overlap.
    let lowered_weights: HashMap<String, f64> = weights
        .map(|map| {
            map.iter()
                .map(|(name, weight)| (name.to_lowercase(), *weight))
                .collect()
        })
        .unwrap_or_default();
    let weight_for = |key: &str| -> f64 {
        lowered_weights.get(key).copied().unwrap_or(1.0)
    };
    let matched: f64 = right_unique
        .iter()
        .filter(|key| left_lower.contains(*key))
        .map(|key| weight_for(key))
        .sum();
    let total: f64 = right_unique.iter().map(|key| weight_for(key)).sum();
    if total == 0.0 {
        0.0
    } else {
        matched / total
    }
}

pub fn hard_filter_passes(user: &UserProfile, job: &Job) -> bool {
    if !job.is_active {
        return false;
    }
    if !user.employment_types.is_empty() && !user.employment_types.contains(&job.employment_type) {
        return false;
    }
    if !user.remote_preferences.is_empty()
        && !user.remote_preferences.contains(&job.remote_type)
        && job.remote_type != "unknown"
    {
        return false;
    }
    if !user.preferred_role_families.is_empty()
        && !user.preferred_role_families.contains(&job.role_family)
        && job.role_family != "Unknown"
    {
        return false;
    }
    if (user.seniority == "internship" || user.seniority == "entry")
        && (job.seniority == "mid" || job.seniority == "senior")
    {
        return false;
    }
    if !user.preferred_locations.is_empty() {
        if let Some(city) = &job.location_city {
            let allowed: HashSet<String> =
                user.preferred_locations.iter().map(|loc| loc.to_lowercase()).collect();
            if !allowed.contains(&city.to_lowercase()) && job.remote_type == "onsite" {
                return false;
            }
        }
    }
    true
}

pub fn generate_candidates(user: &UserProfile, jobs: &[Job], limit: usize) -> Vec<Job> {
    let mut scored: Vec<(f64, Job)> = Vec::new();
    for job in jobs.iter().filter(|job| hard_filter_passes(user, job)) {
        let mut pre_score = 0.0;
        if user.preferred_role_families.contains(&job.role_family) {
            pre_score += 0.5;
        }
        pre_score += 0.5 * weighted_overlap(&user.skills, &job.skills, None);
        scored.push((pre_score, job.clone()));
    }
    scored.sort_by(|left, right| right.0.partial_cmp(&left.0).unwrap_or(std::cmp::Ordering::Equal));
    scored.truncate(limit);
    scored.into_iter().map(|(_, job)| job).collect()
}

/// difflib-compatible gestalt ratio (autojunk never engages on the short
/// title strings this engine compares, matching Python's default there).
fn find_longest_match(
    a: &[char],
    alo: usize,
    ahi: usize,
    _b: &[char],
    blo: usize,
    bhi: usize,
    b2j: &HashMap<char, Vec<usize>>,
) -> (usize, usize, usize) {
    let (mut besti, mut bestj, mut bestsize) = (alo, blo, 0usize);
    let mut j2len: HashMap<usize, usize> = HashMap::new();
    for i in alo..ahi {
        let mut new_j2len: HashMap<usize, usize> = HashMap::new();
        if let Some(js) = b2j.get(&a[i]) {
            for &j in js {
                if j < blo || j >= bhi {
                    continue;
                }
                let k = if j > 0 { j2len.get(&(j - 1)).copied().unwrap_or(0) + 1 } else { 1 };
                new_j2len.insert(j, k);
                if k > bestsize {
                    besti = i + 1 - k;
                    bestj = j + 1 - k;
                    bestsize = k;
                }
            }
        }
        j2len = new_j2len;
    }
    (besti, bestj, bestsize)
}

pub fn sequence_ratio(a_text: &str, b_text: &str) -> f64 {
    let a: Vec<char> = a_text.chars().collect();
    let b: Vec<char> = b_text.chars().collect();
    if a.is_empty() && b.is_empty() {
        return 1.0;
    }
    let mut b2j: HashMap<char, Vec<usize>> = HashMap::new();
    for (index, ch) in b.iter().enumerate() {
        b2j.entry(*ch).or_default().push(index);
    }

    let mut matches = 0usize;
    let mut queue = vec![(0usize, a.len(), 0usize, b.len())];
    while let Some((alo, ahi, blo, bhi)) = queue.pop() {
        let (ai, bj, size) = find_longest_match(&a, alo, ahi, &b, blo, bhi, &b2j);
        if size > 0 {
            matches += size;
            if alo < ai && blo < bj {
                queue.push((alo, ai, blo, bj));
            }
            if ai + size < ahi && bj + size < bhi {
                queue.push((ai + size, ahi, bj + size, bhi));
            }
        }
    }
    2.0 * matches as f64 / (a.len() + b.len()) as f64
}

pub fn token_sort_ratio(left: &str, right: &str) -> f64 {
    let normalize = |text: &str| {
        let mut tokens: Vec<&str> = text.split_whitespace().collect();
        tokens.sort_unstable();
        tokens.join(" ")
    };
    sequence_ratio(&normalize(left), &normalize(right))
}

#[derive(Clone, Debug)]
pub struct Features {
    pub role_score: f64,
    pub skill_score: f64,
    pub experience_score: f64,
    pub location_score: f64,
    pub remote_score: f64,
    pub freshness_score: f64,
    pub behavior_score: f64,
    pub source_quality_score: f64,
    pub semantic_score: f64,
}

fn seniority_order(value: &str) -> i64 {
    match value {
        "internship" => 0,
        "entry" => 1,
        "junior" => 2,
        "mid" => 3,
        "senior" => 4,
        _ => 2,
    }
}

fn freshness_score(job: &Job, now: DateTime<Utc>) -> f64 {
    let Some(posted) = job.posted_at else {
        return 0.3;
    };
    let age_hours = (now - posted).num_seconds() as f64 / 3600.0;
    if age_hours < 0.0 {
        return 0.3;
    }
    if age_hours <= 24.0 {
        1.0
    } else if age_hours <= 72.0 {
        0.8
    } else if age_hours <= 24.0 * 7.0 {
        0.55
    } else if age_hours <= 24.0 * 14.0 {
        0.3
    } else {
        0.1
    }
}

fn source_prior(source: &str) -> f64 {
    match source.to_lowercase().as_str() {
        "linkedin" => 0.9,
        "naukri" => 0.85,
        "indeed" => 0.82,
        "internshala" => 0.84,
        _ => 0.65,
    }
}

pub fn build_features(user: &UserProfile, job: &Job, now: DateTime<Utc>) -> Features {
    // Role
    let mut role_score = 0.0;
    if user.preferred_role_families.contains(&job.role_family) {
        role_score += 0.55;
    }
    if !user.preferred_roles.is_empty() {
        let title = job.title.to_lowercase();
        let best = user
            .preferred_roles
            .iter()
            .map(|role| token_sort_ratio(&title, &role.to_lowercase()))
            .fold(0.0f64, f64::max);
        role_score += 0.45 * best;
    }
    let role_score = role_score.min(1.0);

    // Skill (behavior-weighted overlap, denominator on the job side)
    let skill_score = weighted_overlap(
        &user.skills,
        &job.skills,
        Some(&user.behavior_weights.skill_weights),
    );

    // Experience
    let gap = (seniority_order(&user.seniority) - seniority_order(&job.seniority)).abs();
    let experience_score = (1.0 - 0.25 * gap as f64).max(0.0);

    // Location / remote
    let location_score = if user.preferred_locations.is_empty() {
        0.5
    } else if job.remote_type == "remote" {
        0.8
    } else if job
        .location_city
        .as_ref()
        .map(|city| {
            user.preferred_locations
                .iter()
                .any(|loc| loc.to_lowercase() == city.to_lowercase())
        })
        .unwrap_or(false)
    {
        1.0
    } else {
        0.0
    };
    let remote_score = if user.remote_preferences.is_empty() {
        0.5
    } else if user.remote_preferences.contains(&job.remote_type) {
        1.0
    } else {
        0.0
    };

    // Behavior
    let role_weight = user
        .behavior_weights
        .role_family_weights
        .get(&job.role_family)
        .copied()
        .unwrap_or(0.0);
    let skill_weight = if job.skills.is_empty() {
        0.0
    } else {
        job.skills
            .iter()
            .map(|skill| {
                user.behavior_weights
                    .skill_weights
                    .get(skill)
                    .copied()
                    .unwrap_or(0.0)
            })
            .sum::<f64>()
            / job.skills.len() as f64
    };
    let behavior_score = (0.6 * role_weight + 0.4 * skill_weight).clamp(0.0, 1.0);

    Features {
        role_score,
        skill_score,
        experience_score,
        location_score,
        remote_score,
        freshness_score: freshness_score(job, now),
        behavior_score,
        source_quality_score: source_prior(&job.source),
        semantic_score: 0.0,
    }
}

impl Features {
    pub fn weighted_score(&self) -> f64 {
        let total = self.role_score * 0.25
            + self.skill_score * 0.25
            + self.experience_score * 0.12
            + self.location_score * 0.10
            + self.remote_score * 0.08
            + self.freshness_score * 0.10
            + self.behavior_score * 0.08
            + self.source_quality_score * 0.02
            + self.semantic_score * 0.0;
        (total * 1e6).round() / 1e6
    }

    pub fn to_json(&self, role_family: &str) -> Value {
        json!({
            "role_score": self.role_score,
            "skill_score": self.skill_score,
            "experience_score": self.experience_score,
            "location_score": self.location_score,
            "remote_score": self.remote_score,
            "freshness_score": self.freshness_score,
            "behavior_score": self.behavior_score,
            "source_quality_score": self.source_quality_score,
            "semantic_score": self.semantic_score,
            "extra": {"role_family": role_family},
        })
    }
}

pub fn explain(user: &UserProfile, job: &Job, features: &Features) -> Vec<String> {
    let mut reasons: Vec<String> = Vec::new();

    if features.skill_score >= 0.5 && !job.skills.is_empty() {
        let user_skills: HashSet<String> =
            user.skills.iter().map(|skill| skill.to_lowercase()).collect();
        let matched: Vec<String> = job
            .skills
            .iter()
            .filter(|skill| user_skills.contains(&skill.to_lowercase()))
            .take(3)
            .cloned()
            .collect();
        if !matched.is_empty() {
            reasons.push(format!("Matches your {} skills", matched.join(", ")));
        }
    }
    if features.role_score >= 0.5 {
        reasons.push(format!("Fits your preferred {} roles", job.role_family));
    }
    if features.experience_score >= 0.75 {
        reasons.push("Fits your current experience level".to_owned());
    }
    if features.remote_score >= 1.0 {
        reasons.push(format!(
            "Matches your {} work preference",
            job.remote_type
        ));
    }
    if features.freshness_score >= 0.8 {
        reasons.push("Recently posted".to_owned());
    }
    if reasons.is_empty() {
        reasons.push("General relevance based on your profile".to_owned());
    }
    reasons.truncate(4);
    reasons
}

#[derive(Clone, Debug)]
pub struct Recommendation {
    pub job: Job,
    pub score: f64,
    pub features: Features,
    pub reasons: Vec<String>,
}

pub fn recommend(
    user: &UserProfile,
    jobs: &[Job],
    top_k: usize,
    now: DateTime<Utc>,
) -> Vec<Recommendation> {
    let candidates = generate_candidates(user, jobs, 1000);
    let mut items: Vec<Recommendation> = candidates
        .iter()
        .map(|job| {
            let features = build_features(user, job, now);
            let score = features.weighted_score();
            let reasons = explain(user, job, &features);
            Recommendation {
                job: job.clone(),
                score,
                features,
                reasons,
            }
        })
        .collect();

    items.sort_by(|left, right| {
        right
            .score
            .partial_cmp(&left.score)
            .unwrap_or(std::cmp::Ordering::Equal)
    });

    // Dedup by canonical id, else company::title::city (lowercased).
    let mut seen: HashSet<String> = HashSet::new();
    let mut deduped: Vec<Recommendation> = Vec::new();
    for item in items.into_iter() {
        let key = match &item.job.canonical_job_id {
            Some(canonical) => canonical.clone(),
            None => format!(
                "{}::{}::{}",
                item.job.company.to_lowercase(),
                item.job.title.to_lowercase(),
                item.job.location_city.clone().unwrap_or_default().to_lowercase()
            ),
        };
        if seen.insert(key) {
            deduped.push(item);
        }
    }

    // Diversity caps (at most 2 per company, 3 per title), then backfill
    // in score order when caps would starve top_k.
    let mut company_counts: HashMap<String, usize> = HashMap::new();
    let mut title_counts: HashMap<String, usize> = HashMap::new();
    let mut selected: Vec<Recommendation> = Vec::new();
    let mut skipped: Vec<Recommendation> = Vec::new();
    for item in deduped.into_iter() {
        if selected.len() >= top_k {
            break;
        }
        let company_key = item.job.company.to_lowercase();
        let title_key = item.job.title.to_lowercase();
        if company_counts.get(&company_key).copied().unwrap_or(0) >= 2
            || title_counts.get(&title_key).copied().unwrap_or(0) >= 3
        {
            skipped.push(item);
            continue;
        }
        *company_counts.entry(company_key).or_insert(0) += 1;
        *title_counts.entry(title_key).or_insert(0) += 1;
        selected.push(item);
    }
    for item in skipped.into_iter() {
        if selected.len() >= top_k {
            break;
        }
        selected.push(item);
    }
    selected
}

pub fn recommendation_to_json(item: &Recommendation) -> Value {
    let mut features = item.features.to_json(&item.job.role_family);
    if let Value::Object(map) = &mut features {
        map.insert("extra".into(), json!({"role_family": item.job.role_family}));
    }
    let mut out = Map::new();
    out.insert("job".into(), item.job.raw.clone());
    out.insert("score".into(), json!(item.score));
    out.insert("features".into(), features);
    out.insert("explanation".into(), json!({"reasons": item.reasons}));
    Value::Object(out)
}
