type Position = { id: string; orderIndex: number };

export function orderDiff(current: Position[], ids: string[]) {
  const positions = new Map(current.map(row => [row.id, row.orderIndex]));
  return ids.flatMap((id, index) => positions.get(id) === index + 1 ? [] : [{ id, orderIndex: index + 1 }]);
}
