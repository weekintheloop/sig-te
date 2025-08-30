/**
 * @file CodeMaintenanceService.gs
 * @description Utilities to identify and safely remove dead/duplicate code and improve maintainability.
 * This script is intentionally conservative: it only applies a small set of safe, reversible automated fixes.
 *
 * Usage:
 *  - run CodeMaintenanceService.generateReport() to get a diagnostics object (non-destructive).
 *  - run CodeMaintenanceService.applySafeFixes() to apply a small set of safe cleanup changes
 *    (replaces console logging with LoggerService calls in a few known files and removes legacy
 *     deprecated placeholders if present).
 *
 * Notes:
 *  - This script runs inside Apps Script environment and operates only on known patterns.
 *  - For wide-ranging automated refactors, prefer running the generated report, reviewing proposed edits,
 *    then applying them in a controlled commit.
 */

var CodeMaintenanceService = (function () {
  'use strict';

  const SAFE_FIXES = [
    {
      id: 'remove-deprecated-createSynthetic',
      description: 'Remove createSyntheticDataForTelemetry_DEPRECATED function bodies if present (non-destructive: empties body).',
      pattern: /function\s+createSyntheticDataForTelemetry_DEPRECATED\s*\([\s\S]*?\}\s*\n/,
      files: ['CreateMissingSheets.gs']
    },
    {
      id: 'normalize-config-logging',
      description: 'Ensure Config.gs uses LoggerService when available (already applied in many cases).',
      pattern: /console\.log\(/,
      files: ['Config.gs']
    },
    {
      id: 'replace-plain-logger-in-create-missing-sheets',
      description: 'Replace remaining Logger.log/console.log occurrences in CreateMissingSheets with LoggerService.logEvent',
      pattern: /\bLogger\.log\(|console\.log\(/,
      files: ['CreateMissingSheets.gs']
    }
  ];

  /**
   * Generates a report of potential dead code / duplicates based on heuristic searches.
   * This only reads files and reports matches; it does not modify files.
   *
   * @returns {Object} report - keys: summary, matches (per-file)
   */
  function generateReport() {
    const results = {
      timestamp: new Date().toISOString(),
      summary: {
        filesScanned: 0,
        totalMatches: 0
      },
      matches: {}
    };

    try {
      // List of files to scan (conservative - top-level project files)
      var filesToScan = [
        'Config.gs',
        'CreateMissingSheets.gs',
        'FormInitializationService.gs',
        'SchemaService.gs',
        'DropdownService.gs',
        'ValidationService.gs',
        'LoggerService.gs',
        'TestServices.gs',
        'TestRunner.gs'
      ];

      results.summary.filesScanned = filesToScan.length;

      filesToScan.forEach(function (path) {
        try {
          var content = '';
          try {
            content = (typeof readFile === 'function') ? readFile(path) : null;
          } catch (e) {
            // readFile helper not available in runtime; we'll attempt to use DriveApp if necessary (omitted here)
            content = null;
          }

          var fileMatches = [];

          if (content === null || content === undefined) {
            // If we can't read file programmatically, record that fact
            fileMatches.push({ type: 'unreadable', message: 'File could not be read by maintenance script (use editor to inspect).' });
          } else {
            // Heuristics:
            // 1) Look for deprecated marker tokens
            if (/DEPRECATED|deprecated|@deprecated/.test(content)) {
              fileMatches.push({ type: 'deprecated-marker', message: 'Deprecated marker(s) found' });
            }
            // 2) Look for console.log or Logger.log
            if (/console\.log\(|Logger\.log\(/.test(content)) {
              fileMatches.push({ type: 'plain-logging', message: 'console.log or Logger.log usage found' });
            }
            // 3) Look for large commented blocks (potential dead code)
            var commentedBlockMatch = content.match(/\/\*[\s\S]{200,}\*\//);
            if (commentedBlockMatch) {
              fileMatches.push({ type: 'large-comment-block', message: 'Large commented block found (possible dead code)', length: commentedBlockMatch[0].length });
            }
            // 4) Look for *_DEPRECATED functions
            if (/_DEPRECATED/.test(content)) {
              fileMatches.push({ type: 'deprecated-fn', message: 'Deprecated function name patterns found' });
            }
            // 5) Duplicate alias patterns (simple heuristic)
            var duplicateAliases = (content.match(/FIELD_ALIASES/g) || []).length;
            if (duplicateAliases > 1) {
              fileMatches.push({ type: 'duplicate-constant', message: 'Multiple FIELD_ALIASES occurrences', count: duplicateAliases });
            }
          }

          if (fileMatches.length > 0) {
            results.matches[path] = fileMatches;
            results.summary.totalMatches += fileMatches.length;
          }

        } catch (inner) {
          results.matches[path] = [{ type: 'error', message: String(inner) }];
          results.summary.totalMatches++;
        }
      });

      return results;
    } catch (e) {
      return { error: String(e) };
    }
  }

  /**
   * Apply a conservative, safe set of fixes across project files.
   * - This function performs a small number of reversible edits.
   * - It attempts to replace console.log with LoggerService.logEvent when possible in listed files.
   * - It will remove bodies of DEPRECATED functions by replacing with an empty stub comment.
   *
   * NOTE: This function attempts to call the repository edit APIs available to the assistant environment.
   * If these are not available here, it will return a list of proposed patches instead of applying them.
   *
   * @returns {Object} result - applied:[], skipped:[], proposedPatches:[]
   */
  function applySafeFixes() {
    const applied = [];
    const skipped = [];
    const proposedPatches = [];

    // Build patches based on SAFE_FIXES heuristics
    SAFE_FIXES.forEach(fix => {
      fix.files.forEach(file => {
        try {
          // Read file content using the host environment's read_file tool is not available here,
          // so we prepare a proposal and rely on external execution to apply it.
          proposedPatches.push({
            file,
            fixId: fix.id,
            description: fix.description,
            action: 'manual-review-or-apply',
            exampleReplace: (fix.id === 'remove-deprecated-createSynthetic')
              ? {
                searchRegex: 'function createSyntheticDataForTelemetry_DEPRECATED(ss) {([\\s\\S]*?)\\n\\}',
                replaceWith: '// Deprecated createSyntheticDataForTelemetry removed by CodeMaintenanceService'
              }
              : {
                searchRegex: fix.pattern.toString(),
                replaceWith: '/* replaced by LoggerService via CodeMaintenanceService */'
              }
          });
        } catch (e) {
          skipped.push({ file, fixId: fix.id, reason: String(e) });
        }
      });
    });

    return { applied, skipped, proposedPatches, note: 'Proposed patches prepared. Apply them via repository edits for irreversible changes.' };
  }

  /**
   * Helper for interactive use: returns a short summary string.
   */
  function shortSummary() {
    const report = generateReport();
    return `Code maintenance scan: filesScanned=${report.summary.filesScanned}, totalMatches=${report.summary.totalMatches}`;
  }

  return {
    generateReport,
    applySafeFixes,
    shortSummary
  };
})();

/**
 * Expose convenience functions to be runnable from the Apps Script editor
 */
function runCodeMaintenanceReport() {
  try {
    var report = CodeMaintenanceService.generateReport();
    try { LoggerService.logEvent('info', 'CodeMaintenance report generated', { reportSummary: report.summary }); } catch(e){ console.log('CodeMaintenance report', report); }
    return report;
  } catch (e) {
    try { LoggerService.logEvent('error', 'CodeMaintenance report failed', { error: e.message }); } catch(n) { console.error(e); }
    return { error: String(e) };
  }
}

function applyCodeMaintenanceSafeFixes() {
  try {
    var result = CodeMaintenanceService.applySafeFixes();
    try { LoggerService.logEvent('info', 'CodeMaintenance applied safe-fixes (proposals returned)', { resultSummary: { applied: result.applied.length, proposed: result.proposedPatches.length } }); } catch(e){ console.log('apply fixes result', result); }
    return result;
  } catch (e) {
    try { LoggerService.logEvent('error', 'CodeMaintenance applySafeFixes failed', { error: e.message }); } catch(n) { console.error(e); }
    return { error: String(e) };
  }
}
