import { createInterface } from 'node:readline/promises';
export async function runFallbackInterview(questions, state, onAnswer) {
    const prompt = createInterface({ input: process.stdin, output: process.stdout });
    let answered = 0;
    try {
        for (const question of questions) {
            if (!state.openQuestions.includes(question.id))
                continue;
            process.stdout.write(`\n[${question.id}] ${question.prompt}\n`);
            const raw = await prompt.question('> ');
            await onAnswer(question, raw);
            answered++;
        }
    }
    finally {
        prompt.close();
    }
    return answered;
}
