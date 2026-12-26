import type { Notice } from "./notification-types";
export declare const ACTION_CENTER_VIEWS: string[];
export declare function isActionable(notice: Notice | null | undefined): boolean;
export declare function actionCenter(notices: Notice[], view?: string): { view: "todo" | "avisos" | "todos"; todo: Notice[]; avisos: Notice[]; items: Notice[]; counts: { todo: number; avisos: number; todos: number } };
