export function computeConfidence(questions, state) {
    const required = questions.filter((question) => question.required);
    const total = required.reduce((sum, question) => sum + question.weight, 0);
    const answered = required.filter((question) => state.answers[question.id]).reduce((sum, question) => sum + question.weight, 0);
    const penalty = state.contradictions.length * 0.15;
    const overall = total === 0 ? 1 : Math.max(0, Math.min(1, answered / total - penalty));
    return { overall: Math.round(overall * 100) / 100, missing: required.filter((q) => !state.answers[q.id]).map((q) => q.id) };
}
