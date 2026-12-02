import { SecurityScreen } from '@/features/account/components/security-screen';
import { DATA_EXPORT_LINK_PROBLEMS, type DataExportLinkProblem } from '@/features/account/types/data-export';

type Props = {
  /** `dataExport` — a link to the archive or one of its files that could not be opened (plan 96, step 19). */
  searchParams: Promise<{ dataExport?: string }>;
};

export default async function SecurityPage({ searchParams }: Props) {
  const { dataExport } = await searchParams;
  const problem = DATA_EXPORT_LINK_PROBLEMS.find((p): p is DataExportLinkProblem => p === dataExport) ?? null;
  return <SecurityScreen dataExportProblem={problem} />;
}
