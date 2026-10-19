const tails = new Map<string, Promise<void>>();

/**
 * Runs storage work for one character strictly after any earlier work for the
 * same character has settled (success or failure). Without it a permadeath
 * delete can run while an autosave is still being written; the write then
 * lands after the delete and leaves a save for a dead character. Different
 * characters never wait for each other.
 */
export function withCharacterLock<T>(characterId: string, task: () => Promise<T>): Promise<T> {
  const previous = tails.get(characterId) ?? Promise.resolve();
  const run = previous.then(task);
  const tail = run.then(() => {}, () => {});
  tails.set(characterId, tail);
  void tail.then(() => {
    if (tails.get(characterId) === tail)
      tails.delete(characterId);
  });
  return run;
}
