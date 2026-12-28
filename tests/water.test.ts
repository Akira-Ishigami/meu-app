import { expect, it } from "vitest";
import { cupDetails, cupOf, goalFor, isWater, WATER_DEFAULT, waterTimes } from "@/lib/water";

it("espalha os copos do acordar até uma hora e meia antes de dormir", () => {
  const times = waterTimes(WATER_DEFAULT)!;
  expect(times).toEqual(["07:00", "09:00", "11:00", "13:00", "15:00", "17:00", "19:00", "21:00"]);
});
it("recusa copos perto demais e aceita quem dorme depois da meia-noite", () => {
  expect(waterTimes({ wake: "10:00", sleep: "18:00", goal: 4000, cup: 200 })).toBeNull();
  expect(waterTimes({ wake: "09:00", sleep: "01:00", goal: 2000, cup: 250 })!.at(-1)).toBe("22:30");
});
it("calcula a meta pelo peso dentro da faixa habitual", () => {
  expect([goalFor(70), goalFor(30), goalFor(200)]).toEqual([2500, 1500, 3500]);
});
it("reconhece a água e o tamanho do copo", () => {
  expect(isWater("beber agua")).toBe(true);
  expect(isWater("Comprar água")).toBe(false);
  expect([cupOf(cupDetails(300)), cupOf("")]).toEqual([300, 250]);
});
