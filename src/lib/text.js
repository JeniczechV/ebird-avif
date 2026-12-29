// Skloňování počtů: 1 seznam, 2 až 4 seznamy, 5 a víc (i 22) seznamů.

export const plural = (n, one, few, many) => (n === 1 ? one : n >= 2 && n <= 4 ? few : many);

const counted = (one, few, many) => (n) => `${n} ${plural(n, one, few, many)}`;
export const countLists = counted('seznam', 'seznamy', 'seznamů');
export const countChecklists = counted('checklist', 'checklisty', 'checklistů');
export const countSpecies = counted('druh', 'druhy', 'druhů');
