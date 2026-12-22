import { describe, expect, it } from "vitest";
import { getHostingDebt } from "./hosting-cycle";

const at = (y: number, m: number, d: number) => new Date(y, m - 1, d, 12);

describe("getHostingDebt", () => {
  it("se activa el 22 y no antes", () => {
    expect(getHostingDebt(at(2026, 12, 21))).toBeNull();
    expect(getHostingDebt(at(2026, 12, 22))?.daysLeft).toBe(10);
  });

  it("se apaga al marcar el mes pago y vuelve el 22 siguiente", () => {
    expect(getHostingDebt(at(2026, 12, 22), "2026-12")).toBeNull();
    expect(getHostingDebt(at(2027, 1, 21), "2026-12")).toBeNull();
    expect(getHostingDebt(at(2027, 1, 22), "2026-12")?.dueDate).toEqual(new Date(2027, 0, 22));
  });

  it("no reinicia el plazo si se acumulan cuotas impagas", () => {
    const debt = getHostingDebt(at(2027, 1, 25));
    expect(debt?.dueDate).toEqual(new Date(2026, 11, 22));
    expect(debt?.daysLeft).toBe(0);
  });

  it("ignora un mes pago mal escrito", () => {
    expect(getHostingDebt(at(2026, 12, 22), "diciembre")).not.toBeNull();
  });
});
