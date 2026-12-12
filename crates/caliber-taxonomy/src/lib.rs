//! Single owner of the shared skills/roles/seniority taxonomy.
//!
//! The JSON files stay in `caliber_intelligence/.../taxonomy/` (the one
//! location historically shared by JS and Python) and are embedded at
//! compile time. Key order is observable behaviour (role tie-breaking),
//! so parsing preserves document order.

use serde_json::Value;
use std::collections::HashMap;
use std::sync::OnceLock;

const SKILLS_JSON: &str =
    include_str!("../../../caliber_intelligence/recommendation_engine/taxonomy/skills.json");
const ROLES_JSON: &str =
    include_str!("../../../caliber_intelligence/recommendation_engine/taxonomy/roles.json");
const ROLE_FAMILIES_JSON: &str =
    include_str!("../../../caliber_intelligence/recommendation_engine/taxonomy/role_families.json");
const SENIORITY_JSON: &str =
    include_str!("../../../caliber_intelligence/recommendation_engine/taxonomy/seniority.json");

/// (canonical, aliases) pairs in file order.
pub type TaxonomyEntries = Vec<(String, Vec<String>)>;

fn parse_entries(raw: &str) -> TaxonomyEntries {
    let value: Value =
        serde_json::from_str(raw).expect("bundled taxonomy JSON must be valid");
    let object = value
        .as_object()
        .expect("bundled taxonomy JSON must be an object");
    object
        .iter()
        .map(|(canonical, aliases)| {
            let aliases = aliases
                .as_array()
                .map(|items| {
                    items
                        .iter()
                        .filter_map(|item| item.as_str().map(str::to_owned))
                        .collect()
                })
                .unwrap_or_default();
            (canonical.clone(), aliases)
        })
        .collect()
}

fn skills_once() -> &'static TaxonomyEntries {
    static VALUE: OnceLock<TaxonomyEntries> = OnceLock::new();
    VALUE.get_or_init(|| parse_entries(SKILLS_JSON))
}

fn roles_once() -> &'static TaxonomyEntries {
    static VALUE: OnceLock<TaxonomyEntries> = OnceLock::new();
    VALUE.get_or_init(|| parse_entries(ROLES_JSON))
}

fn seniority_once() -> &'static TaxonomyEntries {
    static VALUE: OnceLock<TaxonomyEntries> = OnceLock::new();
    VALUE.get_or_init(|| parse_entries(SENIORITY_JSON))
}

fn families_once() -> &'static HashMap<String, String> {
    static VALUE: OnceLock<HashMap<String, String>> = OnceLock::new();
    VALUE.get_or_init(|| {
        let value: Value =
            serde_json::from_str(ROLE_FAMILIES_JSON).expect("bundled taxonomy JSON must be valid");
        value
            .as_object()
            .expect("bundled taxonomy JSON must be an object")
            .iter()
            .filter_map(|(role, family)| {
                family.as_str().map(|family| (role.clone(), family.to_owned()))
            })
            .collect()
    })
}

/// Canonical skill -> alias list, in file order.
pub fn skills_taxonomy() -> &'static TaxonomyEntries {
    skills_once()
}

/// Canonical role -> alias list, in file order.
pub fn roles_taxonomy() -> &'static TaxonomyEntries {
    roles_once()
}

/// Seniority level -> keyword list, in file order.
pub fn seniority_taxonomy() -> &'static TaxonomyEntries {
    seniority_once()
}

/// Role -> role family lookup.
pub fn role_families() -> &'static HashMap<String, String> {
    families_once()
}

/// (alias lowercased, canonical) pairs for skills, canonical first per entry.
pub fn skill_aliases() -> Vec<(String, String)> {
    let mut aliases = Vec::new();
    for (canonical, values) in skills_taxonomy() {
        aliases.push((canonical.to_lowercase(), canonical.clone()));
        for alias in values {
            aliases.push((alias.to_lowercase(), canonical.clone()));
        }
    }
    aliases
}

/// Role candidates (canonical + aliases, lowercased) in file order.
pub fn role_candidates() -> Vec<(String, Vec<String>)> {
    roles_taxonomy()
        .iter()
        .map(|(canonical, values)| {
            let mut candidates = vec![canonical.to_lowercase()];
            candidates.extend(values.iter().map(|value| value.to_lowercase()));
            (canonical.clone(), candidates)
        })
        .collect()
}

/// Lowercase and collapse whitespace (JS/Python `normalizeText`).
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

/// Canonical skills mentioned in text (word-boundary alias match), sorted.
pub fn extract_skills(text: &str) -> Vec<String> {
    let normalized = normalize_text(text);
    let mut found = std::collections::HashSet::new();
    for (alias, canonical) in skill_aliases() {
        if contains_bounded(&normalized, &alias) {
            found.insert(canonical);
        }
    }
    let mut result: Vec<String> = found.into_iter().collect();
    result.sort();
    result
}

/// Sorted unique role families for the given roles (unknown roles dropped).
pub fn role_families_for_roles(roles: &[String]) -> Vec<String> {
    let families = role_families();
    let mut result: Vec<String> = roles
        .iter()
        .filter_map(|role| families.get(role).cloned())
        .collect();
    result.sort();
    result.dedup();
    result
}
