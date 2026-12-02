import { Download } from 'lucide-react';
import { reportToMarkdown, serializeReport } from '../../core/report';
import type { Report } from '../../core/types';
import { ICON_PROPS } from '../iconProps';
import { downloadText, reportFileName } from '../state/download';

/** Exports the current Report as JSON or Markdown (spec 01 R5.2, task 10.4). */
export function ReportDownloads(props: { report: Report }) {
  const { report } = props;
  return (
    <div className="button-row">
      <button
        type="button"
        className="button"
        onClick={() => {
          downloadText(
            reportFileName(report.target.name, 'json'),
            serializeReport(report),
            'application/json',
          );
        }}
      >
        <Download {...ICON_PROPS} />
        <span>Download JSON</span>
      </button>
      <button
        type="button"
        className="button"
        onClick={() => {
          downloadText(
            reportFileName(report.target.name, 'md'),
            reportToMarkdown(report),
            'text/markdown',
          );
        }}
      >
        <Download {...ICON_PROPS} />
        <span>Download Markdown</span>
      </button>
    </div>
  );
}
