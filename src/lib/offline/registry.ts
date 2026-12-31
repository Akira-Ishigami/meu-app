import { saveAlarm, saveNotify, saveSleep, setAlarmActive, setRings, startAlarm } from "@/lib/actions/alarms";
import { saveClaudeKey } from "@/lib/actions/claude";
import { savePosition, setPageMarked, setVerseMarked } from "@/lib/actions/bible";
import { answerEntry, archiveNote, archiveReminder, archiveTask, emailToTask, postponeTask, quickCapture, saveNote, saveReminder, saveTask, setReminderActive, setReminderDone, setTaskDone } from "@/lib/actions/items";
import { saveName, saveSong, saveSpotifyClient, saveYouTubeClient } from "@/lib/actions/me";
import { addListItems, archiveItem, buyWish, resetList, saveBill, saveBudget, saveEvent, saveExpense, saveIncome, saveItem, saveList, saveMove, savePlace, saveWish, setBillPaid, setItemDone, undoBuyWish } from "@/lib/actions/life";
import { saveWater } from "@/lib/actions/water";
import { stopCalendar } from "@/lib/actions/calendar";
import { testPush } from "@/lib/actions/push";
import { archivePlan, createPlan, saveReadingTime, saveRoutine, setDayRead, startRoutine } from "@/lib/actions/reading";

/** O que pode ser feito sem internet e enviado depois. Todas podem se repetir sem duplicar nada. */
export const OFFLINE_ACTIONS = {
  saveTask, emailToTask, setTaskDone, postponeTask, archiveTask, quickCapture, saveNote, archiveNote,
  saveReminder, setReminderActive, setReminderDone, archiveReminder, answerEntry,
  saveExpense, saveIncome, saveMove, saveWish, buyWish, undoBuyWish, saveBill, setBillPaid, saveBudget,
  saveEvent, savePlace, saveList, saveItem, addListItems, setItemDone, resetList, archiveItem,
  setDayRead, savePosition, setVerseMarked, setPageMarked, setRings,
};

/** Dependem do que está no servidor na hora, então pedem internet. */
export const ONLINE_ACTIONS = { testPush, stopCalendar, saveSleep, saveWater, archivePlan, createPlan, saveReadingTime, saveRoutine, startRoutine, saveName, saveSong, saveSpotifyClient, saveYouTubeClient, saveClaudeKey, saveAlarm, startAlarm, setAlarmActive, saveNotify };

export type Registry = typeof OFFLINE_ACTIONS & typeof ONLINE_ACTIONS;
export type ActionName = keyof Registry;
