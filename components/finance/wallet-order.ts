export function walletDropIndex(index: number, distance: number, stride: number, count: number) {
  return Math.max(0, Math.min(count - 1, Math.round(index + distance / stride)));
}

export function moveWallet<T>(wallets: T[], from: number, to: number): T[] {
  if (from === to || from < 0 || to < 0 || from >= wallets.length || to >= wallets.length) return wallets;
  const next = [...wallets];
  const [wallet] = next.splice(from, 1);
  next.splice(to, 0, wallet);
  return next;
}
