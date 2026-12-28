"use client";

import * as service from "@/services/budgetService";
import { useTravelMutation } from "./useTripState";

export function useBudgetMutations() {
  return {
    addExpense: useTravelMutation(service.addExpense),
    updateExpense: useTravelMutation(service.updateExpense),
    removeExpense: useTravelMutation(service.removeExpense),
    addSettlement: useTravelMutation(service.addSettlement),
    removeSettlement: useTravelMutation(service.removeSettlement),
    toggleSettlement: useTravelMutation(service.toggleSettlement),
  };
}
