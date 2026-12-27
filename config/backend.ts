import { app } from "@/config/firebase";
import Constants from "expo-constants";
import { getFunctions } from "firebase/functions";

export const budgettFunctions = getFunctions(app, "asia-south1");
export const budgettBackendEnabled = Constants.expoConfig?.extra?.budgettBackendEnabled === true;
