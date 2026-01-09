'use client';

import { useMemo, useState } from 'react';

type FlagLevel = 'info' | 'warning' | 'critical';

export type PlagiarismFlag = { level: FlagLevel; message: string };

export type SimilarityMetrics = { jaccard: number; cosine: number; lcs: number };

export type SimilarityMatch = {
  sourceId: string;
  sourceName: string;
  similarity: number;
  matchedPhrases: string[];
  metrics: SimilarityMetrics;
};

export type PlagiarismQuestionReport = {
  questionId: string;
  questionPrompt: string;
  overallScore: number;
  originalityScore: number;
  matches: SimilarityMatch[];
  flags: PlagiarismFlag[];
  fingerprint: string;
  wordCount: number;
  analyzedAt: string;
};

export type AttemptPlagiarismReport = {
  attemptId: string;
  studentName: string;
  quizTitle: string;
  reports: PlagiarismQuestionReport[];
  overallFlagged: boolean;
};

function scoreColor(score: number) {
  if (score >= 80) return 'text-red-700 bg-red-100 dark:text-red-300 dark:bg-red-900/30';
  if (score >= 50) return 'text-yellow-700 bg-yellow-100 dark:text-yellow-300 dark:bg-yellow-900/30';
  if (score >= 30) return 'text-blue-700 bg-blue-100 dark:text-blue-300 dark:bg-blue-900/30';
  return 'text-green-700 bg-green-100 dark:text-green-300 dark:bg-green-900/30';
}

function flagColor(level: FlagLevel) {
  if (level === 'critical') return 'text-red-700 bg-red-100 dark:text-red-300 dark:bg-red-900/30';
  if (level === 'warning') return 'text-yellow-700 bg-yellow-100 dark:text-yellow-300 dark:bg-yellow-900/30';
  return 'text-blue-700 bg-blue-100 dark:text-blue-300 dark:bg-blue-900/30';
}

export default function PlagiarismReport({ report }: { report: AttemptPlagiarismReport }) {
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});

  const analyzedCount = report.reports.length;
  const flaggedCount = report.reports.filter((r) => r.overallScore >= 50).length;

  const sortedReports = useMemo(
    () => [...report.reports].sort((a, b) => b.overallScore - a.overallScore),
    [report.reports]
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-sm text-gray-600 dark:text-gray-400">Plagiarism Raporu</p>
          <p className="text-base font-semibold text-gray-900 dark:text-white">
            {report.studentName} • {report.quizTitle}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <span className="px-3 py-1 rounded-full text-sm font-medium text-gray-700 bg-gray-100 dark:text-gray-300 dark:bg-gray-800">
            Analiz: {analyzedCount}
          </span>
          <span
            className={`px-3 py-1 rounded-full text-sm font-medium ${
              report.overallFlagged
                ? 'text-red-700 bg-red-100 dark:text-red-300 dark:bg-red-900/30'
                : 'text-green-700 bg-green-100 dark:text-green-300 dark:bg-green-900/30'
            }`}
          >
            Flagged: {flaggedCount}
          </span>
        </div>
      </div>

      {sortedReports.length === 0 ? (
        <div className="text-sm text-gray-500 dark:text-gray-400">
          Bu denemede analiz edilebilir metin cevabı bulunamadı.
        </div>
      ) : (
        <div className="space-y-3">
          {sortedReports.map((r) => {
            const isOpen = !!expanded[r.questionId];
            const topMatches = r.matches?.slice(0, 3) ?? [];

            return (
              <div key={r.questionId} className="border border-gray-200 dark:border-gray-700 rounded-lg p-4">
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <p className="font-medium text-gray-900 dark:text-white">{r.questionPrompt}</p>
                    <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                      Kelime: {r.wordCount} • Fingerprint: {r.fingerprint} •{' '}
                      {new Date(r.analyzedAt).toLocaleString('tr-TR')}
                    </p>
                  </div>
                  <div className="flex flex-col items-end gap-2">
                    <span className={`px-3 py-1 rounded-full text-sm font-semibold ${scoreColor(r.overallScore)}`}>
                      Benzerlik: %{r.overallScore}
                    </span>
                    <span className="px-3 py-1 rounded-full text-sm font-semibold text-gray-700 bg-gray-100 dark:text-gray-300 dark:bg-gray-800">
                      Orijinallik: %{r.originalityScore}
                    </span>
                  </div>
                </div>

                {r.flags?.length > 0 && (
                  <div className="flex flex-wrap gap-2 mt-3">
                    {r.flags.map((f, idx) => (
                      <span key={idx} className={`px-2 py-1 rounded-md text-xs font-medium ${flagColor(f.level)}`}>
                        {f.message}
                      </span>
                    ))}
                  </div>
                )}

                <div className="mt-3">
                  {topMatches.length === 0 ? (
                    <p className="text-sm text-gray-500 dark:text-gray-400">Benzer kaynak bulunamadı.</p>
                  ) : (
                    <div className="space-y-2">
                      {topMatches.map((m) => (
                        <div
                          key={m.sourceId}
                          className="flex flex-wrap items-center justify-between gap-2 bg-gray-50 dark:bg-gray-800 rounded-md px-3 py-2"
                        >
                          <p className="text-sm text-gray-900 dark:text-white truncate">{m.sourceName}</p>
                          <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${scoreColor(m.similarity)}`}>
                            %{m.similarity}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {(r.matches?.length ?? 0) > 0 && (
                  <div className="mt-3">
                    <button
                      type="button"
                      onClick={() => setExpanded((prev) => ({ ...prev, [r.questionId]: !prev[r.questionId] }))}
                      className="text-sm text-blue-600 hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300"
                    >
                      {isOpen ? 'Detayları gizle' : 'Detayları göster'}
                    </button>
                  </div>
                )}

                {isOpen && (r.matches?.length ?? 0) > 0 && (
                  <div className="mt-4 space-y-3">
                    {r.matches.slice(0, 5).map((m) => (
                      <div key={m.sourceId} className="border border-gray-200 dark:border-gray-700 rounded-md p-3">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-sm font-medium text-gray-900 dark:text-white">{m.sourceName}</p>
                          <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${scoreColor(m.similarity)}`}>
                            %{m.similarity}
                          </span>
                        </div>
                        <div className="text-xs text-gray-600 dark:text-gray-400 mt-1">
                          Jaccard: %{m.metrics.jaccard} • Cosine: %{m.metrics.cosine} • LCS: %{m.metrics.lcs}
                        </div>
                        {m.matchedPhrases?.length > 0 && (
                          <div className="mt-2 flex flex-wrap gap-2">
                            {m.matchedPhrases.slice(0, 10).map((p, idx) => (
                              <span
                                key={idx}
                                className="text-xs px-2 py-1 rounded-md bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-300"
                              >
                                {p}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

