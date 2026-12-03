"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.DEFAULT_PLAYERS = exports.DEFAULT_TEAMS = void 0;
exports.seedDatabase = seedDatabase;
const client_1 = require("@prisma/client");
const prisma = new client_1.PrismaClient();
exports.DEFAULT_TEAMS = [
    {
        slotNumber: 1,
        name: 'Royal Strikers',
        shortCode: 'RST',
        color: '#D4AF37',
        ownerName: 'Vikram Mehta',
        coOwnerName: 'Rohan Malhotra',
    },
    {
        slotNumber: 2,
        name: 'Emerald Warriors',
        shortCode: 'EMW',
        color: '#10B981',
        ownerName: 'Arjun Nair',
        coOwnerName: 'Siddharth Rao',
    },
    {
        slotNumber: 3,
        name: 'Crimson Titans',
        shortCode: 'CRT',
        color: '#EF4444',
        ownerName: 'Kabir Sharma',
        coOwnerName: null,
    },
    {
        slotNumber: 4,
        name: 'Azure Mavericks',
        shortCode: 'AZM',
        color: '#38BDF8',
        ownerName: 'Neha Deshmukh',
        coOwnerName: 'Amitabh Joshi',
    },
    {
        slotNumber: 5,
        name: 'Saffron Monarchs',
        shortCode: 'SFM',
        color: '#F59E0B',
        ownerName: 'Rajeev Verma',
        coOwnerName: null,
    },
    {
        slotNumber: 6,
        name: 'Silver Renegades',
        shortCode: 'SLR',
        color: '#94A3B8',
        ownerName: 'Devika Kapoor',
        coOwnerName: 'Pranav Kulkarni',
    },
];
exports.DEFAULT_PLAYERS = [
    { serialNumber: 101, formNumber: 'F-001', name: 'Aarav Sharma', role: 'Batsman', fitness: 'Fit - Full Match Ready' },
    { serialNumber: 102, formNumber: 'F-002', name: 'Rohan Verma', role: 'All-rounder', fitness: 'Fit - Yo-Yo 17.4' },
    { serialNumber: 103, formNumber: 'F-003', name: 'Ishaan Patel', role: 'Wicketkeeper-Batsman', fitness: 'Fit -Cleared by Physio' },
    { serialNumber: 104, formNumber: 'F-004', name: 'Karan Singhania', role: 'Bowler', fitness: 'Fit - 138 kmph Peak' },
    { serialNumber: 105, formNumber: 'F-005', name: 'Devansh Kulkarni', role: 'Batsman', fitness: 'Fit - No Restrictions' },
    { serialNumber: 106, formNumber: 'F-006', name: 'Siddharth Iyer', role: 'Bowler', fitness: 'Fit - Spin Specialist' },
    { serialNumber: 107, formNumber: 'F-007', name: 'Vivaan Reddy', role: 'All-rounder', fitness: 'Minor Finger Tape - Cleared' },
    { serialNumber: 108, formNumber: 'F-008', name: 'Aditya Nair', role: 'Wicketkeeper', fitness: 'Fit - Full Agility' },
    { serialNumber: 109, formNumber: 'F-009', name: 'Pranav Deshmukh', role: 'Batsman', fitness: 'Fit - High Stamina' },
    { serialNumber: 110, formNumber: 'F-010', name: 'Harshvardhan Joshi', role: 'Bowler', fitness: 'Fit - Death Over Specialist' },
    { serialNumber: 111, formNumber: 'F-011', name: 'Nikhil Choudhary', role: 'All-rounder', fitness: 'Fit - Full Workload' },
    { serialNumber: 112, formNumber: 'F-012', name: 'Yashwant Rao', role: 'Batsman', fitness: 'Fit - Opening Specialist' },
    { serialNumber: 113, formNumber: 'F-013', name: 'Arjun Malhotra', role: 'Bowler', fitness: 'Recovering Knee - 2 Overs Max' },
    { serialNumber: 114, formNumber: 'F-014', name: 'Rishabh Bansal', role: 'Wicketkeeper-Batsman', fitness: 'Fit - Power Hitter' },
    { serialNumber: 115, formNumber: 'F-015', name: 'Tanmay Gokhale', role: 'All-rounder', fitness: 'Fit - Yo-Yo 16.9' },
    { serialNumber: 116, formNumber: 'F-016', name: 'Kunal Chatterjee', role: 'Bowler', fitness: 'Fit - Left-Arm Swing' },
    { serialNumber: 117, formNumber: 'F-017', name: 'Samarth Bhatia', role: 'Batsman', fitness: 'Fit - Middle Order Anchor' },
    { serialNumber: 118, formNumber: 'F-018', name: 'Omkar Sawant', role: 'Bowler', fitness: 'Fit - Leg Break Googly' },
    { serialNumber: 119, formNumber: 'F-019', name: 'Dhruv Khanna', role: 'All-rounder', fitness: 'Fit - Fast Bowling AR' },
    { serialNumber: 120, formNumber: 'F-020', name: 'Manav Trivedi', role: 'Wicketkeeper', fitness: 'Fit - Cleared' },
    { serialNumber: 121, formNumber: 'F-021', name: 'Lakshya Saxena', role: 'Batsman', fitness: 'Fit - Strike Rate 152' },
    { serialNumber: 122, formNumber: 'F-022', name: 'Varun Menon', role: 'Bowler', fitness: 'Shoulder Strapped - Cleared' },
    { serialNumber: 123, formNumber: 'F-023', name: 'Shubham Tiwari', role: 'All-rounder', fitness: 'Fit - Spin + Lower Order' },
    { serialNumber: 124, formNumber: 'F-024', name: 'Tejas Bhosale', role: 'Batsman', fitness: 'Fit - Full Match Ready' },
    { serialNumber: 125, formNumber: 'F-025', name: 'Anirudh Sengupta', role: 'Bowler', fitness: 'Fit - Yorker Specialist' },
    { serialNumber: 126, formNumber: 'F-026', name: 'Kabir Ahuja', role: 'Wicketkeeper-Batsman', fitness: 'Fit - Full Fitness' },
    { serialNumber: 127, formNumber: 'F-027', name: 'Parthiv Shah', role: 'All-rounder', fitness: 'Fit - All Formats' },
    { serialNumber: 128, formNumber: 'F-028', name: 'Zeeshan Qureshi', role: 'Bowler', fitness: 'Fit - Express Pace' },
    { serialNumber: 129, formNumber: 'F-029', name: 'Gaurav Solanki', role: 'Batsman', fitness: 'Fit - Captaincy Experience' },
    { serialNumber: 130, formNumber: 'F-030', name: 'Nitin Rajpurohit', role: 'All-rounder', fitness: 'Fit - Finisher & Off-Spin' },
];
async function seedDatabase() {
    await prisma.tournamentSettings.upsert({
        where: { id: 1 },
        update: {},
        create: {
            id: 1,
            name: 'Premier Local Cricket League 2026',
            subtitle: 'Official Live Player Auction',
            rngDurationMs: 4000,
            quickBidIncrements: JSON.stringify([50, 100, 200, 500]),
            soundEnabled: true,
            customRoles: JSON.stringify([
                'Batsman',
                'Bowler',
                'All-rounder',
                'Wicketkeeper',
                'Wicketkeeper-Batsman',
            ]),
        },
    });
    await prisma.auctionState.upsert({
        where: { id: 1 },
        update: {},
        create: {
            id: 1,
            phase: 'WELCOME',
            stage: 'IDLE',
            currentBid: 0,
            isPaused: false,
            roundNumber: 1,
            isReauction: false,
            rngDurationMs: 4000,
        },
    });
    const existingTeams = await prisma.team.count();
    if (existingTeams === 0) {
        for (const t of exports.DEFAULT_TEAMS) {
            await prisma.team.create({
                data: {
                    ...t,
                    startingBudget: 8000,
                    amountSpent: 0,
                    remainingBudget: 8000,
                },
            });
        }
    }
    const existingPlayers = await prisma.player.count();
    if (existingPlayers === 0) {
        for (const p of exports.DEFAULT_PLAYERS) {
            await prisma.player.create({
                data: {
                    ...p,
                    status: 'AVAILABLE',
                    wasDrawnInRound: false,
                },
            });
        }
    }
}
if (require.main === module) {
    seedDatabase()
        .then(async () => {
        console.log('Database seeded successfully with 6 teams and 30 players.');
        await prisma.$disconnect();
    })
        .catch(async (err) => {
        console.error('Seed error:', err);
        await prisma.$disconnect();
        process.exit(1);
    });
}
