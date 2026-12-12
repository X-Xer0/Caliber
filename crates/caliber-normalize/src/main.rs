//! caliber-normalize sidecar: stdin {"source","now"?,"jobs":[...snake]}
//! -> stdout [...camel]. Errors exit 2 with a JSON error on stdout.

use chrono::{DateTime, Utc};
use serde_json::{json, Value};
use std::io::Read;

fn fail(kind: &str, message: &str) -> ! {
    eprintln!("caliber-normalize {kind}: {message}");
    println!("{}", json!({"error": message, "kind": kind}));
    std::process::exit(2);
}

fn main() {
    let mut input = String::new();
    if std::io::stdin().read_to_string(&mut input).is_err() {
        fail("internal", "failed to read stdin");
    }

    let payload: Value = match serde_json::from_str(&input) {
        Ok(value) => value,
        Err(error) => fail("validation", &format!("invalid JSON payload: {error}")),
    };

    let source = payload
        .get("source")
        .and_then(Value::as_str)
        .unwrap_or("unknown");
    let now: DateTime<Utc> = payload
        .get("now")
        .and_then(Value::as_str)
        .and_then(|text| DateTime::parse_from_rfc3339(text).ok())
        .map(|parsed| parsed.with_timezone(&Utc))
        .unwrap_or_else(Utc::now);

    let jobs = match payload.get("jobs").and_then(Value::as_array) {
        Some(jobs) => jobs,
        None => fail("validation", "payload.jobs must be an array"),
    };

    let normalized: Vec<Value> = jobs
        .iter()
        .map(|job| caliber_normalize::normalize_scraped_job(job, source, now))
        .collect();

    match serde_json::to_string(&normalized) {
        Ok(output) => println!("{output}"),
        Err(error) => fail("internal", &format!("failed to serialize output: {error}")),
    }
}
