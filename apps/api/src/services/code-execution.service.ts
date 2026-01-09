import axios from 'axios';

/**
 * Judge0 Code Execution Service
 * Safely execute code in sandboxed environment
 */
export class CodeExecutionService {
    private judge0Url: string;
    private judge0ApiKey: string;
    private enabled: boolean = false;

    constructor() {
        this.judge0Url = process.env.JUDGE0_URL || 'https://judge0-ce.p.rapidapi.com';
        this.judge0ApiKey = process.env.JUDGE0_API_KEY || '';
        this.enabled = !!this.judge0ApiKey;

        if (!this.enabled) {
            console.warn('⚠️  Judge0 not configured. Code execution disabled.');
            console.warn('   Set JUDGE0_URL and JUDGE0_API_KEY in .env');
        }
    }

    /**
     * Language IDs for Judge0
     */
    private languageIds: Record<string, number> = {
        'python': 71,      // Python 3
        'javascript': 63,  // JavaScript (Node.js)
        'java': 62,        // Java
        'cpp': 54,         // C++ (GCC)
        'c': 50,           // C (GCC)
        'csharp': 51,      // C#
        'php': 68,         // PHP
        'ruby': 72,        // Ruby
        'go': 60,          // Go
        'rust': 73,        // Rust
    };

    /**
     * Execute code and get result
     */
    async executeCode(
        code: string,
        language: string,
        input?: string,
        timeLimit?: number,
        memoryLimit?: number
    ) {
        if (!this.enabled) {
            throw new Error('Code execution not configured');
        }

        const languageId = this.languageIds[language.toLowerCase()];
        if (!languageId) {
            throw new Error(`Unsupported language: ${language}`);
        }

        try {
            // Submit code
            const submission = await axios.post(
                `${this.judge0Url}/submissions?base64_encoded=false&wait=true`,
                {
                    source_code: code,
                    language_id: languageId,
                    stdin: input || '',
                    cpu_time_limit: timeLimit || 5,
                    memory_limit: (memoryLimit || 128) * 1024, // Convert MB to KB
                },
                {
                    headers: {
                        'Content-Type': 'application/json',
                        'X-RapidAPI-Key': this.judge0ApiKey,
                        'X-RapidAPI-Host': 'judge0-ce.p.rapidapi.com',
                    },
                }
            );

            const result = submission.data;

            return {
                stdout: result.stdout || '',
                stderr: result.stderr || '',
                status: this.getStatusName(result.status.id),
                time: result.time,
                memory: result.memory,
                compilationError: result.compile_output || null,
            };
        } catch (error) {
            console.error('Code execution error:', error);
            throw new Error('Code execution failed');
        }
    }

    /**
     * Run code against test cases
     */
    async runTestCases(
        code: string,
        language: string,
        testCases: Array<{ input: string; expectedOutput: string }>,
        timeLimit?: number,
        memoryLimit?: number
    ) {
        const results = [];

        for (const testCase of testCases) {
            const result = await this.executeCode(
                code,
                language,
                testCase.input,
                timeLimit,
                memoryLimit
            );

            const passed = this.compareOutput(result.stdout, testCase.expectedOutput);

            results.push({
                input: testCase.input,
                expectedOutput: testCase.expectedOutput,
                actualOutput: result.stdout,
                passed,
                status: result.status,
                time: result.time,
                memory: result.memory,
                error: result.stderr || result.compilationError,
            });

            // Stop on first failure (optional)
            // if (!passed) break;
        }

        const passedCount = results.filter(r => r.passed).length;
        const score = passedCount / testCases.length;

        return {
            results,
            passedCount,
            totalCount: testCases.length,
            score,
            allPassed: passedCount === testCases.length,
        };
    }

    /**
     * Compare outputs (trim whitespace)
     */
    private compareOutput(actual: string, expected: string): boolean {
        const normalizeOutput = (str: string) =>
            str
                .trim()
                .split('\n')
                .map(line => line.trim())
                .filter(line => line.length > 0)
                .join('\n');

        return normalizeOutput(actual) === normalizeOutput(expected);
    }

    /**
     * Get status name from status ID
     */
    private getStatusName(statusId: number): string {
        const statuses: Record<number, string> = {
            1: 'In Queue',
            2: 'Processing',
            3: 'Accepted',
            4: 'Wrong Answer',
            5: 'Time Limit Exceeded',
            6: 'Compilation Error',
            7: 'Runtime Error (SIGSEGV)',
            8: 'Runtime Error (SIGXFSZ)',
            9: 'Runtime Error (SIGFPE)',
            10: 'Runtime Error (SIGABRT)',
            11: 'Runtime Error (NZEC)',
            12: 'Runtime Error (Other)',
            13: 'Internal Error',
            14: 'Exec Format Error',
        };

        return statuses[statusId] || 'Unknown';
    }

    /**
     * Get supported languages
     */
    getSupportedLanguages() {
        return Object.keys(this.languageIds);
    }
}

export const codeExecutionService = new CodeExecutionService();
