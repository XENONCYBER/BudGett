export const unitScale = 1_000_000;

export function investmentUnits(quantity: number) {
    const units = Math.round(quantity * unitScale);
    if (!(quantity > 0) || !Number.isSafeInteger(units) || units < 1 || Math.abs(quantity * unitScale - units) > 0.001) {
        throw new Error("Enter a positive quantity with up to six decimal places.");
    }
    return units;
}

export function investmentValueMinor(units: number, price: number) {
    const total = Math.round((units / unitScale) * price * 100);
    if (!Number.isSafeInteger(total) || total < 0 || !Number.isFinite(price) || price < 0) {
        throw new Error("Enter a valid valuation.");
    }
    return total;
}

export function basisForSale(totalUnits: number, totalBasis: number, soldUnits: number) {
    if (!(Number.isSafeInteger(soldUnits) && soldUnits > 0 && soldUnits <= totalUnits) ||
        !Number.isSafeInteger(totalBasis) || totalBasis < 0) throw new Error("The sale exceeds the holding quantity.");
    return soldUnits === totalUnits ? totalBasis : Math.round(totalBasis * (soldUnits / totalUnits));
}
