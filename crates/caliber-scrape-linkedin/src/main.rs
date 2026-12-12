//! caliber-scrape-linkedin sidecar: stdin {keyword, location, max_pages}
//! -> stdout JSON array in the linkedin.py contract. Diagnostics on
//! stderr only; stdout stays pure JSON.

use serde_json::{json, Value};
use std::io::Read;
use std::time::{Duration, SystemTime, UNIX_EPOCH};

const USER_AGENT: &str = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36";

fn fail_validation(message: &str) -> ! {
    eprintln!("caliber-scrape-linkedin validation: {message}");
    println!("{}", json!({"error": message, "kind": "validation"}));
    std::process::exit(2);
}

fn rand_u64() -> u64 {
    let nanos = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_nanos() as u64)
        .unwrap_or(0x9E3779B97F4A7C15);
    let mut state = nanos ^ (std::process::id() as u64).wrapping_mul(0x9E3779B97F4A7C15);
    // xorshift64*
    state ^= state >> 12;
    state ^= state << 25;
    state ^= state >> 27;
    state.wrapping_mul(0x2545F4914F6CDD1D)
}

fn sleep_range(min_ms: u64, max_ms: u64) {
    if max_ms <= min_ms {
        std::thread::sleep(Duration::from_millis(min_ms));
        return;
    }
    let span = max_ms - min_ms;
    let offset = rand_u64() % (span + 1);
    std::thread::sleep(Duration::from_millis(min_ms + offset));
}

fn build_client() -> reqwest::blocking::Client {
    reqwest::blocking::Client::builder()
        .timeout(Duration::from_secs(15))
        .user_agent(USER_AGENT)
        .build()
        .unwrap_or_else(|_| reqwest::blocking::Client::new())
}

fn fetch_detail(
    client: &reqwest::blocking::Client,
    job_id: &str,
) -> Option<Value> {
    let url = caliber_scrape_linkedin::detail_url(job_id);
    let result = (|| -> Option<Value> {
        let response = client
            .get(&url)
            .header("Accept", "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8")
            .header("Accept-Language", "en-US,en;q=0.5")
            .send()
            .ok()?;
        if !response.status().is_success() {
            eprintln!("Failed to fetch job posting {job_id}: HTTP {}", response.status());
            return None;
        }
        let html = response.text().ok()?;
        eprintln!("Successfully fetched job posting {job_id}");
        Some(caliber_scrape_linkedin::parse_job_detail(&html, job_id))
    })();
    // Mirror the Python finally-sleep pacing.
    sleep_range(2000, 5000);
    result
}

fn main() {
    let mut input = String::new();
    if std::io::stdin().read_to_string(&mut input).is_err() {
        eprintln!("failed to read stdin");
        println!("{}", json!({"error": "failed to read stdin", "kind": "internal"}));
        std::process::exit(2);
    }

    let payload: Value = match serde_json::from_str(&input) {
        Ok(value) => value,
        Err(error) => fail_validation(&format!("invalid JSON payload: {error}")),
    };

    let keyword = match payload.get("keyword").and_then(Value::as_str) {
        Some(text) if !text.trim().is_empty() => text.to_owned(),
        _ => fail_validation("keyword is required"),
    };
    let location = payload
        .get("location")
        .and_then(Value::as_str)
        .unwrap_or("India")
        .to_owned();
    let max_pages: usize = match payload.get("max_pages") {
        None | Some(Value::Null) => 1,
        Some(Value::Number(number)) => number
            .as_u64()
            .map(|value| (value as usize).clamp(1, 3))
            .unwrap_or(1),
        Some(_) => fail_validation("max_pages must be a number"),
    };

    eprintln!("Starting LinkedIn scrape: {keyword} in {location}");
    let client = build_client();

    let mut all_ids: Vec<String> = Vec::new();
    for page in 0..max_pages {
        let start = page * 25;
        let url = caliber_scrape_linkedin::search_url(&keyword, &location, start);
        eprintln!("Fetching job listings for page {}...", page + 1);

        let html = match client.get(&url).send() {
            Ok(response) if response.status().is_success() => match response.text() {
                Ok(text) => text,
                Err(error) => {
                    eprintln!("Failed to read listings page {}: {error}", page + 1);
                    break;
                }
            },
            Ok(response) => {
                eprintln!(
                    "Failed to fetch job list page {}: HTTP {}",
                    page + 1,
                    response.status()
                );
                break;
            }
            Err(error) => {
                eprintln!("Failed to fetch job list page {}: {error}", page + 1);
                break;
            }
        };

        let page_ids = caliber_scrape_linkedin::parse_search_ids(&html);
        if page_ids.is_empty() {
            eprintln!("No jobs found on page {}. Stopping pagination.", page + 1);
            break;
        }
        all_ids.extend(page_ids);
        sleep_range(1000, 3000);
    }
    eprintln!("Total job IDs collected: {}", all_ids.len());

    // Five-wide detail fetches, mirroring the Python thread pool while
    // preserving result order.
    let mut jobs: Vec<Value> = Vec::new();
    for chunk in all_ids.chunks(5) {
        let results: Vec<Option<Value>> = std::thread::scope(|scope| {
            let handles: Vec<_> = chunk
                .iter()
                .map(|job_id| {
                    let client_ref = &client;
                    scope.spawn(move || fetch_detail(client_ref, job_id))
                })
                .collect();
            handles
                .into_iter()
                .map(|handle| handle.join().ok().flatten())
                .collect()
        });
        jobs.extend(results.into_iter().flatten());
    }

    eprintln!("Scraping complete.");
    match serde_json::to_string(&jobs) {
        Ok(output) => println!("{output}"),
        Err(error) => {
            eprintln!("failed to serialize output: {error}");
            println!("{}", json!({"error": "failed to serialize output", "kind": "internal"}));
            std::process::exit(2);
        }
    }
}
