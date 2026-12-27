export function emailError(email: string) {
    const address = email.trim();
    if (!address) return 'Email is required';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)) return 'Enter a valid email address';
}
