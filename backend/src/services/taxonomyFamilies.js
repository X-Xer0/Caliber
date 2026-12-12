import fs from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';

// Role -> family lookup over the shared taxonomy JSON. Job normalization
// and recommendation scoring live in Rust sidecars; Node only needs this
// mapping when sanitizing locally edited preferences.
const __dirname = dirname(fileURLToPath(import.meta.url));
const taxonomyDir = join(
  __dirname,
  '../../../caliber_intelligence/recommendation_engine/taxonomy',
);

const roleFamilies = JSON.parse(
  fs.readFileSync(join(taxonomyDir, 'role_families.json'), 'utf-8'),
);

function getRoleFamiliesForRoles(roles = []) {
  return [
    ...new Set(roles.map(role => roleFamilies[role]).filter(Boolean)),
  ].sort();
}

export default { getRoleFamiliesForRoles };
export { getRoleFamiliesForRoles };
