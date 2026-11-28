import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';
import { evaluate } from "./expr.js";
const CATALOG_PATH = fileURLToPath(new URL('./catalog.yaml', import.meta.url));
export async function loadCatalog() {
    return parse(readFileSync(CATALOG_PATH, 'utf8'));
}
export function applicableQuestions(catalog, context) {
    const facts = context.facts ?? {};
    return catalog.filter((question) => {
        const profiles = question.profiles;
        if (!profiles.includes('all') && !profiles.includes(context.profile))
            return false;
        if (question.when && !evaluate(question.when, { ...facts, profile: context.profile }))
            return false;
        if (question.answeredBy && Object.prototype.hasOwnProperty.call(facts, question.answeredBy))
            return false;
        return true;
    });
}
