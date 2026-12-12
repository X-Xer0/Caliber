//! caliber-resume sidecar: stdin {user_id?, text} ->
//! stdout bridge-shaped {parsed_resume, user_profile}.
//! Errors exit 2 with a JSON error on stdout.

use serde_json::{json, Value};
use std::io::Read;

fn fail(kind: &str, message: &str) -> ! {
    eprintln!("caliber-resume {kind}: {message}");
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

    let text = match payload.get("text").and_then(Value::as_str) {
        Some(text) => text,
        None => fail("validation", "missing or non-string field: text"),
    };
    let user_id = payload
        .get("user_id")
        .and_then(Value::as_str)
        .unwrap_or("local");

    let output = caliber_resume::analyze_text(text, user_id);
    match serde_json::to_string(&output) {
        Ok(serialized) => println!("{serialized}"),
        Err(error) => fail("internal", &format!("failed to serialize output: {error}")),
    }
}
