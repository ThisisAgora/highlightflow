// Types for backups.cjs (used by tests that check server and shell agree on names).
export declare const RETENTION: Record<string, number>;
export declare function dateStamp(d: Date): string;
export declare function timeStamp(d: Date): string;
export declare function dailyBackupName(d: Date): string;
export declare function backupsToPrune(names: string[], kind: string, keep: number): string[];
export declare function pruneBackups(backupDir: string, retention?: Record<string, number>): string[];
export declare function copyDatabase(src: string, dest: string): void;
export declare function uniquePath(dir: string, name: string): string;
export declare function createDailyBackup(opts: { database: string; backupDir: string; now?: Date }): string | null;
export declare function restoreDatabase(opts: {
  database: string;
  backupFile: string;
  backupDir: string;
  now?: Date;
}): string | null;
