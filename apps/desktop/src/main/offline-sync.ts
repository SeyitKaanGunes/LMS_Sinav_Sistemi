import Database from 'better-sqlite3';
import * as path from 'path';
import { app } from 'electron';

interface CourseData {
    id: string;
    title: string;
    description?: string;
    modules?: ModuleData[];
}

interface ModuleData {
    id: string;
    title: string;
    order?: number;
    contents?: ContentData[];
    quizzes?: QuizData[];
}

interface ContentData {
    id: string;
    type: string;
    title: string;
}

interface QuizData {
    id: string;
    title: string;
}

interface CachedCourse {
    id: string;
    title: string;
    description: string | null;
    data: string;
    cachedAt: number;
}

export class OfflineSync {
    private db: Database.Database;
    private apiUrl: string;

    constructor(apiUrl: string) {
        this.apiUrl = apiUrl;

        const dbPath = path.join(app.getPath('userData'), 'offline-cache.db');
        this.db = new Database(dbPath);

        this.initDatabase();
    }

    private initDatabase(): void {
        this.db.exec(`
            CREATE TABLE IF NOT EXISTS courses (
                id TEXT PRIMARY KEY,
                title TEXT NOT NULL,
                description TEXT,
                data TEXT NOT NULL,
                cached_at INTEGER NOT NULL
            );

            CREATE TABLE IF NOT EXISTS contents (
                id TEXT PRIMARY KEY,
                course_id TEXT NOT NULL,
                type TEXT NOT NULL,
                title TEXT NOT NULL,
                local_path TEXT,
                data TEXT NOT NULL,
                cached_at INTEGER NOT NULL,
                FOREIGN KEY (course_id) REFERENCES courses(id)
            );

            CREATE TABLE IF NOT EXISTS modules (
                id TEXT PRIMARY KEY,
                course_id TEXT NOT NULL,
                title TEXT NOT NULL,
                order_num INTEGER NOT NULL,
                data TEXT NOT NULL,
                cached_at INTEGER NOT NULL,
                FOREIGN KEY (course_id) REFERENCES courses(id)
            );

            CREATE TABLE IF NOT EXISTS quizzes (
                id TEXT PRIMARY KEY,
                module_id TEXT NOT NULL,
                title TEXT NOT NULL,
                data TEXT NOT NULL,
                cached_at INTEGER NOT NULL,
                FOREIGN KEY (module_id) REFERENCES modules(id)
            );

            CREATE TABLE IF NOT EXISTS pending_actions (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                action_type TEXT NOT NULL,
                payload TEXT NOT NULL,
                created_at INTEGER NOT NULL,
                synced INTEGER DEFAULT 0
            );

            CREATE INDEX IF NOT EXISTS idx_contents_course ON contents(course_id);
            CREATE INDEX IF NOT EXISTS idx_modules_course ON modules(course_id);
            CREATE INDEX IF NOT EXISTS idx_quizzes_module ON quizzes(module_id);
        `);
    }

    async syncCourse(courseId: string, token?: string): Promise<boolean> {
        try {
            const headers: Record<string, string> = {
                'Content-Type': 'application/json',
            };

            if (token) {
                headers['Authorization'] = `Bearer ${token}`;
            }

            const response = await fetch(`${this.apiUrl}/api/courses/${courseId}`, {
                headers,
            });

            if (!response.ok) {
                throw new Error(`Failed to fetch course: ${response.status}`);
            }

            const courseData = await response.json() as CourseData;
            const now = Date.now();

            const insertCourse = this.db.prepare(`
                INSERT OR REPLACE INTO courses (id, title, description, data, cached_at)
                VALUES (?, ?, ?, ?, ?)
            `);

            insertCourse.run(
                courseData.id,
                courseData.title,
                courseData.description || null,
                JSON.stringify(courseData),
                now
            );

            if (courseData.modules) {
                const insertModule = this.db.prepare(`
                    INSERT OR REPLACE INTO modules (id, course_id, title, order_num, data, cached_at)
                    VALUES (?, ?, ?, ?, ?, ?)
                `);

                const insertContent = this.db.prepare(`
                    INSERT OR REPLACE INTO contents (id, course_id, type, title, local_path, data, cached_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?)
                `);

                const insertQuiz = this.db.prepare(`
                    INSERT OR REPLACE INTO quizzes (id, module_id, title, data, cached_at)
                    VALUES (?, ?, ?, ?, ?)
                `);

                for (const mod of courseData.modules) {
                    insertModule.run(
                        mod.id,
                        courseId,
                        mod.title,
                        mod.order || 0,
                        JSON.stringify(mod),
                        now
                    );

                    if (mod.contents) {
                        for (const content of mod.contents) {
                            insertContent.run(
                                content.id,
                                courseId,
                                content.type,
                                content.title,
                                null,
                                JSON.stringify(content),
                                now
                            );
                        }
                    }

                    if (mod.quizzes) {
                        for (const quiz of mod.quizzes) {
                            insertQuiz.run(
                                quiz.id,
                                mod.id,
                                quiz.title,
                                JSON.stringify(quiz),
                                now
                            );
                        }
                    }
                }
            }

            return true;
        } catch (error) {
            console.error('Sync error:', error);
            return false;
        }
    }

    getCachedCourses(): CachedCourse[] {
        const stmt = this.db.prepare('SELECT * FROM courses ORDER BY cached_at DESC');
        const rows = stmt.all() as { id: string; title: string; description: string | null; data: string; cached_at: number }[];

        return rows.map(row => ({
            id: row.id,
            title: row.title,
            description: row.description,
            data: row.data,
            cachedAt: row.cached_at,
        }));
    }

    getCachedCourse(courseId: string): CourseData | null {
        const stmt = this.db.prepare('SELECT data FROM courses WHERE id = ?');
        const row = stmt.get(courseId) as { data: string } | undefined;

        if (row) {
            return JSON.parse(row.data) as CourseData;
        }
        return null;
    }

    getCachedModules(courseId: string): ModuleData[] {
        const stmt = this.db.prepare('SELECT data FROM modules WHERE course_id = ? ORDER BY order_num');
        const rows = stmt.all(courseId) as { data: string }[];

        return rows.map(row => JSON.parse(row.data) as ModuleData);
    }

    getCachedContents(courseId: string): (ContentData & { localPath: string | null })[] {
        const stmt = this.db.prepare('SELECT * FROM contents WHERE course_id = ?');
        const rows = stmt.all(courseId) as { data: string; local_path: string | null }[];

        return rows.map(row => ({
            ...(JSON.parse(row.data) as ContentData),
            localPath: row.local_path,
        }));
    }

    setContentLocalPath(contentId: string, localPath: string): void {
        const stmt = this.db.prepare('UPDATE contents SET local_path = ? WHERE id = ?');
        stmt.run(localPath, contentId);
    }

    addPendingAction(actionType: string, payload: unknown): void {
        const stmt = this.db.prepare(`
            INSERT INTO pending_actions (action_type, payload, created_at)
            VALUES (?, ?, ?)
        `);
        stmt.run(actionType, JSON.stringify(payload), Date.now());
    }

    getPendingActions(): { id: number; action_type: string; payload: string; created_at: number }[] {
        const stmt = this.db.prepare('SELECT * FROM pending_actions WHERE synced = 0 ORDER BY created_at');
        return stmt.all() as { id: number; action_type: string; payload: string; created_at: number }[];
    }

    markActionSynced(actionId: number): void {
        const stmt = this.db.prepare('UPDATE pending_actions SET synced = 1 WHERE id = ?');
        stmt.run(actionId);
    }

    clearCache(): void {
        this.db.exec(`
            DELETE FROM courses;
            DELETE FROM modules;
            DELETE FROM contents;
            DELETE FROM quizzes;
            DELETE FROM pending_actions;
        `);
    }

    close(): void {
        this.db.close();
    }
}
