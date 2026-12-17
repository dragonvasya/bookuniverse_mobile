export const READING_AXES = [
    { title: 'Тип реальности', low: 'Реализм', middle: 'Смешанная реальность', high: 'Фантастика' },
    { title: 'Характер повествования', low: 'Действие', middle: 'Баланс', high: 'Размышление' },
    { title: 'Эмоциональная тональность', low: 'Надежда, оптимизм', middle: 'Амбивалентность', high: 'Трагизм, пессимизм' },
    { title: 'Сложность формы', low: 'Простая, доступная', middle: 'Средняя', high: 'Сложная, экспериментальная' },
    { title: 'Литературная ориентация', low: 'Современная литература', middle: 'Промежуточное положение', high: 'Классика' },
];

const AXIS_LIMIT = 5;
const AXIS_COUNT = READING_AXES.length;

export function cleanReadingAxes(axes) {
    return Array.isArray(axes) && axes.length === AXIS_COUNT &&
        Object.keys(axes).length === AXIS_COUNT &&
        axes.every(value => Number.isInteger(value) && Math.abs(value) <= AXIS_LIMIT) ? axes.slice() : null;
}

export function summarizeReadingAxes(books, axesFor, weightFor = () => 1) {
    const eligible = books.map(book => ({ book, weight: weightFor(book) })).filter(({ weight }) => weight > 0);
    const scored = eligible.map(({ book, weight }) => ({ axes: cleanReadingAxes(axesFor(book)), weight })).filter(({ axes }) => axes);
    const weight = scored.reduce((total, entry) => total + entry.weight, 0);
    if (!weight) return { axes: null, spread: null, breadth: null, count: 0, total: eligible.length };

    const axes = READING_AXES.map((_, j) => scored.reduce((sum, entry) => sum + entry.axes[j] * entry.weight, 0) / weight);
    const spread = axes.map((mean, j) =>
        Math.sqrt(scored.reduce((sum, entry) => sum + (entry.axes[j] - mean) ** 2 * entry.weight, 0) / weight));
    const breadth = 100 * spread.reduce((sum, deviation) => sum + deviation, 0) / (AXIS_COUNT * AXIS_LIMIT);
    return { axes, spread, breadth, count: scored.length, total: eligible.length };
}

export function readingStyleFit(user, club) {
    if (!user?.axes || !club?.axes) return null;
    const distance = user.axes.reduce((sum, score, index) => sum + Math.abs(score - club.axes[index]), 0);
    return 100 * (1 - Math.min(distance, AXIS_COUNT * AXIS_LIMIT * 2) / (AXIS_COUNT * AXIS_LIMIT * 2));
}
