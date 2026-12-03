import * as XLSX from 'xlsx';
import { prisma } from '../db.js';

export interface ImportedPlayerRow {
  serialNumber: number;
  formNumber: string;
  name: string;
  role: string;
  fitness: string;
}

export function parsePlayersSpreadsheet(buffer: Buffer): {
  rows: ImportedPlayerRow[];
  errors: string[];
} {
  const workbook = XLSX.read(buffer, { type: 'buffer' });
  const sheetName = workbook.SheetNames[0];
  if (!sheetName) {
    return { rows: [], errors: ['Spreadsheet contains no sheets'] };
  }
  const sheet = workbook.Sheets[sheetName];
  const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: '' });

  const rows: ImportedPlayerRow[] = [];
  const errors: string[] = [];
  const seenSerials = new Set<number>();

  const pick = (obj: Record<string, unknown>, keys: string[]): string => {
    const normalizedMap = new Map<string, unknown>();
    for (const [k, v] of Object.entries(obj)) {
      normalizedMap.set(k.toLowerCase().replace(/[^a-z0-9]/g, ''), v);
    }
    for (const key of keys) {
      const val = normalizedMap.get(key.toLowerCase().replace(/[^a-z0-9]/g, ''));
      if (val !== undefined && String(val).trim() !== '') {
        return String(val).trim();
      }
    }
    return '';
  };

  rawRows.forEach((raw, idx) => {
    const rowNum = idx + 2;
    const serialStr = pick(raw, ['serialnumber', 'serialno', 'serial', 'srno', 'sr', 'sno']);
    const formNumber = pick(raw, ['formnumber', 'formno', 'form', 'fno']) || `F-${serialStr || rowNum}`;
    const name = pick(raw, ['playername', 'name', 'fullname', 'player']);
    const role = pick(raw, ['playerrole', 'role', 'category', 'position']) || 'Batsman';
    const fitness = pick(raw, ['fitness', 'fitnessstatus', 'medical', 'health']) || 'Fit';

    const serialNumber = Number.parseInt(serialStr, 10);
    if (!Number.isInteger(serialNumber) || serialNumber <= 0) {
      errors.push(`Row ${rowNum}: Invalid or missing Serial Number "${serialStr}"`);
      return;
    }
    if (!name) {
      errors.push(`Row ${rowNum}: Missing Player Name`);
      return;
    }
    if (seenSerials.has(serialNumber)) {
      errors.push(`Row ${rowNum}: Duplicate Serial Number ${serialNumber} inside uploaded file`);
      return;
    }
    seenSerials.add(serialNumber);

    rows.push({
      serialNumber,
      formNumber,
      name,
      role,
      fitness,
    });
  });

  return { rows, errors };
}

export async function generateAuctionExcelBuffer(): Promise<Buffer> {
  const [teams, players, transactions] = await Promise.all([
    prisma.team.findMany({
      orderBy: { slotNumber: 'asc' },
      include: { players: { orderBy: { soldPrice: 'desc' } } },
    }),
    prisma.player.findMany({
      orderBy: { serialNumber: 'asc' },
      include: { team: true },
    }),
    prisma.auctionTransaction.findMany({
      orderBy: { id: 'desc' },
      include: { player: true, team: true },
    }),
  ]);

  const wb = XLSX.utils.book_new();

  const allPlayersSheet = XLSX.utils.json_to_sheet(
    players.map((p) => ({
      'Serial Number': p.serialNumber,
      'Form Number': p.formNumber,
      'Player Name': p.name,
      Role: p.role,
      Fitness: p.fitness,
      Status: p.status,
      'Sold Price': p.soldPrice ?? '',
      'Assigned Team': p.team?.name ?? '',
    }))
  );
  XLSX.utils.book_append_sheet(wb, allPlayersSheet, 'All Players');

  const soldSheet = XLSX.utils.json_to_sheet(
    players
      .filter((p) => p.status === 'SOLD')
      .map((p) => ({
        'Serial Number': p.serialNumber,
        'Form Number': p.formNumber,
        'Player Name': p.name,
        Role: p.role,
        Fitness: p.fitness,
        'Sold Price': p.soldPrice ?? 0,
        Team: p.team?.name ?? '',
      }))
  );
  XLSX.utils.book_append_sheet(wb, soldSheet, 'Sold Players');

  const unsoldSheet = XLSX.utils.json_to_sheet(
    players
      .filter((p) => p.status === 'UNSOLD')
      .map((p) => ({
        'Serial Number': p.serialNumber,
        'Form Number': p.formNumber,
        'Player Name': p.name,
        Role: p.role,
        Fitness: p.fitness,
      }))
  );
  XLSX.utils.book_append_sheet(wb, unsoldSheet, 'Unsold Players');

  const teamsSheet = XLSX.utils.json_to_sheet(
    teams.map((t) => ({
      Slot: t.slotNumber,
      'Team Name': t.name,
      Code: t.shortCode,
      Owner: t.ownerName,
      'Co-Owner': t.coOwnerName ?? '',
      'Starting Budget': t.startingBudget,
      'Amount Spent': t.amountSpent,
      'Remaining Budget': t.remainingBudget,
      'Players Purchased': t.players.length,
    }))
  );
  XLSX.utils.book_append_sheet(wb, teamsSheet, 'Team Budgets');

  const txSheet = XLSX.utils.json_to_sheet(
    transactions.map((tr) => ({
      ID: tr.id,
      Type: tr.type,
      'Serial Number': tr.player.serialNumber,
      Player: tr.player.name,
      Team: tr.team?.name ?? '',
      Amount: tr.amount,
      Round: tr.roundNumber,
      Undone: tr.isUndone ? 'Yes' : 'No',
      Note: tr.note ?? '',
      Timestamp: tr.createdAt.toISOString(),
    }))
  );
  XLSX.utils.book_append_sheet(wb, txSheet, 'Transactions');

  return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
}

export async function generateAuctionCsvString(): Promise<string> {
  const players = await prisma.player.findMany({
    orderBy: { serialNumber: 'asc' },
    include: { team: true },
  });

  const sheet = XLSX.utils.json_to_sheet(
    players.map((p) => ({
      'Serial Number': p.serialNumber,
      'Form Number': p.formNumber,
      'Player Name': p.name,
      Role: p.role,
      Fitness: p.fitness,
      Status: p.status,
      'Sold Price': p.soldPrice ?? '',
      'Assigned Team': p.team?.name ?? '',
    }))
  );
  return XLSX.utils.sheet_to_csv(sheet);
}

export function generateSampleTemplateCsv(): string {
  const sample = [
    { 'Serial Number': 101, 'Form Number': 'F-001', 'Player Name': 'Virat Sample', Role: 'Batsman', Fitness: 'Fit' },
    { 'Serial Number': 102, 'Form Number': 'F-002', 'Player Name': 'Jasprit Sample', Role: 'Bowler', Fitness: 'Fit - Full Match Ready' },
  ];
  const sheet = XLSX.utils.json_to_sheet(sample);
  return XLSX.utils.sheet_to_csv(sheet);
}
