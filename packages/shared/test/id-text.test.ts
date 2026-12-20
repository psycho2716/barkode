import { describe, expect, it } from "vitest";
import { findDates, namesMatch, readIdText } from "../src";

const today = new Date("2026-12-20T00:00:00Z");

describe("findDates", () => {
  it("reads the common formats", () => {
    expect(findDates("1990/01/15")).toEqual(["1990-01-15"]);
    expect(findDates("01/15/1990")).toEqual(["1990-01-15"]);
    expect(findDates("15/01/1990")).toEqual(["1990-01-15"]);
    expect(findDates("JANUARY 15, 1990")).toEqual(["1990-01-15"]);
    expect(findDates("15 JAN 1990")).toEqual(["1990-01-15"]);
    expect(findDates("Feb 30, 1990")).toEqual([]);
  });
});

describe("readIdText", () => {
  it("reads a PhilSys ID", () => {
    const text = `REPUBLIKA NG PILIPINAS
Republic of the Philippines
PAMBANSANG PAGKAKAKILANLAN
Philippine Identification Card
Apelyido/Last Name
DELA CRUZ
Mga Pangalan/Given Names
JUAN
Gitnang Apelyido/Middle Name
PEREZ
Petsa ng Kapanganakan/Date of Birth
JANUARY 15, 1960
Tirahan/Address
123 RIZAL ST, CALAPAN CITY`;
    const r = readIdText(text, today);
    expect(r).toEqual({ name: "JUAN PEREZ DELA CRUZ", birthDate: "1960-01-15" });
    expect(namesMatch("Juan P. Dela Cruz", r.name!)).toBe(true);
  });

  it("reads a driver's license", () => {
    const text = `REPUBLIC OF THE PHILIPPINES
DEPARTMENT OF TRANSPORTATION
LAND TRANSPORTATION OFFICE
DRIVER'S LICENSE
Last Name, First Name, Middle Name
SANTOS, MARIA CLARA REYES
Nationality Sex Date of Birth Weight (kg) Height(m)
PHL F 1995/06/01 55 1.60
Address
BLK 1 LOT 2, BATANGAS CITY
License No. N01-12-345678 Expiration Date 2030/06/01`;
    expect(readIdText(text, today)).toEqual({ name: "SANTOS, MARIA CLARA REYES", birthDate: "1995-06-01" });
  });

  it("reads a passport", () => {
    const text = `REPUBLIKA NG PILIPINAS
PASAPORTE / PASSPORT
Apelyido / Surname
REYES
Pangalan / Given names
ANA MARIE
Panggitnang apelyido / Middle name
LOPEZ
Petsa ng kapanganakan / Date of birth
02 MAR 2001
Date of issue 10 JAN 2022 Valid until 09 JAN 2032`;
    expect(readIdText(text, today)).toEqual({ name: "ANA MARIE LOPEZ REYES", birthDate: "2001-03-02" });
  });

  it("falls back to the earliest date and a NAME label", () => {
    const text = `SCHOOL ID
NAME
PEDRO PENDUKO
VALID UNTIL 2027-06-30
2005-09-09`;
    expect(readIdText(text, today)).toEqual({ name: "PEDRO PENDUKO", birthDate: "2005-09-09" });
  });

  it("returns nulls when nothing is readable", () => {
    expect(readIdText("~~ blurry ~~", today)).toEqual({ name: null, birthDate: null });
  });
});
