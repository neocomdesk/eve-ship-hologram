export function createPuffRing(capacity, lasts) {
    let marks = [];
    let next = 0;
    const alive = (now) => {
        marks = marks.filter(({ born }) => now - born < lasts);
        return Math.min(capacity, marks.reduce((sum, { count }) => sum + count, 0));
    };
    const runsOf = (from, count) => {
        const first = ((from % capacity) + capacity) % capacity;
        const whole = Math.min(count, capacity - first);
        return [
            { first, count: whole },
            { first: 0, count: count - whole },
        ].filter((run) => run.count > 0);
    };
    return {
        add(count, now) {
            const held = Math.min(count, capacity);
            if (held === 0)
                return [];
            marks.push({ count: held, born: now });
            const runs = runsOf(next, held);
            next = (next + held) % capacity;
            return runs;
        },
        live(now) {
            const count = alive(now);
            return count > 0 ? runsOf(next - count, count) : [];
        },
        clear() {
            marks = [];
        },
    };
}
