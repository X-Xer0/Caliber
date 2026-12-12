//! caliber-engine sidecar: stdin recommend payload
//! {user_profile, jobs, top_k?, now?} -> stdout {recommendations:[...]}.
//! Errors exit 2 with a JSON error on stdout (bridge-compatible shape).

use chrono::{DateTime, Utc};
use serde_json::{json, Value};
use std::io::Read;

fn fail(kind: &str, message: &str) -> ! {
    eprintln!("caliber-engine {kind}: {message}");
    println!("{}", json!({"error": message, "kind": kind}));
    std::process::exit(2);
}

fn validation(message: String) -> ! {
    fail("validation", &message)
}

fn main() {
    let mut input = String::new();
    if std::io::stdin().read_to_string(&mut input).is_err() {
        fail("internal", "failed to read stdin");
    }

    let payload: Value = match serde_json::from_str(&input) {
        Ok(value) => value,
        Err(error) => validation(format!("invalid JSON payload: {error}")),
    };

    let user_value = match payload.get("user_profile") {
        Some(value) => value.clone(),
        None => validation("missing field: user_profile".to_owned()),
    };
    let user = match caliber_engine::parse_user(&user_value) {
        Ok(user) => user,
        Err(error) => validation(error),
    };

    let job_values = match payload.get("jobs").and_then(Value::as_array) {
        Some(jobs) => jobs.clone(),
        None => validation("missing or non-array field: jobs".to_owned()),
    };
    let mut jobs = Vec::new();
    for value in &job_values {
        // Accept camelCase Mongo documents directly (converted through
        // the normalize crate) alongside the snake_case wire shape.
        let converted;
        let candidate = if value.get("job_id").is_none() && value.get("_id").is_some() {
            converted = caliber_normalize::to_recommendation_job(value);
            &converted
        } else {
            value
        };
        match caliber_engine::parse_job(candidate) {
            Ok(job) => jobs.push(job),
            Err(error) => validation(error),
        }
    }

    let top_k = match payload.get("top_k") {
        None | Some(Value::Null) => 20usize,
        Some(Value::Number(number)) => match number.as_u64() {
            Some(value @ 1..=100) => value as usize,
            _ => validation("top_k must be an integer between 1 and 100".to_owned()),
        },
        Some(_) => validation("top_k must be an integer between 1 and 100".to_owned()),
    };

    let now: DateTime<Utc> = payload
        .get("now")
        .and_then(Value::as_str)
        .and_then(|text| DateTime::parse_from_rfc3339(text).ok())
        .map(|parsed| parsed.with_timezone(&Utc))
        .unwrap_or_else(Utc::now);

    let items = caliber_engine::recommend(&user, &jobs, top_k, now);
    let recommendations: Vec<Value> = items
        .iter()
        .map(caliber_engine::recommendation_to_json)
        .collect();

    match serde_json::to_string(&json!({"recommendations": recommendations})) {
        Ok(output) => println!("{output}"),
        Err(error) => fail("internal", &format!("failed to serialize output: {error}")),
    }
}
