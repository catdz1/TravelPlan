import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { SEED_DATA as seed } from "../fixtures/trip";
import { exportIcs } from "@/lib/export-ics";

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-28T07:00:00Z"));
});
afterEach(() => { vi.useRealTimers(); });

test("lịch có 12 sự kiện riêng, đúng ngày, giờ và thời điểm xuất", () => {
  const file = exportIcs(seed.days, seed.activities);
  expect(file.startsWith("BEGIN:VCALENDAR\r\nVERSION:2.0\r\n")).toBe(true);
  expect(file.endsWith("END:VCALENDAR\r\n")).toBe(true);
  const events = [...file.matchAll(/BEGIN:VEVENT\r\n([\s\S]*?)END:VEVENT\r\n/g)].map(m => m[1]);
  expect(events).toHaveLength(12);
  expect(new Set(events.map(e => e.match(/UID:(.+)/)?.[1])).size).toBe(12);
  expect(events.map(e => e.match(/DTSTART:(\d{8})T/)?.[1])).toEqual([
    "20270109", "20270109", "20270109", "20270110", "20270110", "20270110",
    "20270111", "20270111", "20270111", "20270111", "20270112", "20270112",
  ]);
  for (const event of events) {
    expect(event).toContain("DTSTAMP:20261228T070000Z\r\n");
    expect(event).toMatch(/DTEND:202701(09|10|11|12)T\d{6}\r\n/);
  }
  expect(events[0]).toContain("DTSTART:20270109T093000\r\nDTEND:20270109T110000");
  expect(events[11]).toContain("DTSTART:20270112T141500\r\nDTEND:20270112T150000");
});

test("gấp dòng theo byte UTF-8, thoát ký tự và cộng giờ qua nửa đêm", () => {
  const activity = { ...seed.activities[0], title: "Đà Nẵng ".repeat(18), note: "A,B;C\\D\r\nE", start_time: "23:45" };
  const file = exportIcs(seed.days, [activity]);
  for (const line of file.split("\r\n")) expect(Buffer.byteLength(line)).toBeLessThanOrEqual(75);
  expect(file.replaceAll("\r\n ", "")).toContain("SUMMARY:" + activity.title + "\r\n");
  expect(file).toContain("DESCRIPTION:A\\,B\\;C\\\\D\\nE");
  expect(file).toContain("DTEND:20270110T011500");
});
