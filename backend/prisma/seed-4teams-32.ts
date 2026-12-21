import { PrismaClient } from '@prisma/client';
import { CATEGORY_DEFAULTS, PLAYER_CATEGORIES } from '../src/common/constants';

const prisma = new PrismaClient();

const TEAMS = [
  {
    teamCode: 'TM-01',
    name: 'Chennai Warriors',
    primaryColor: '#f59e0b',
    captainName: 'Karthik Subramanian',
    captainEmployeeId: 'EMP001',
  },
  {
    teamCode: 'TM-02',
    name: 'Super Strikers',
    primaryColor: '#06b6d4',
    captainName: 'Rohan Deshmukh',
    captainEmployeeId: 'EMP002',
  },
  {
    teamCode: 'TM-03',
    name: 'Royal Challengers',
    primaryColor: '#ef4444',
    captainName: 'Siddharth Rao',
    captainEmployeeId: 'EMP003',
  },
  {
    teamCode: 'TM-04',
    name: 'Thunder Kings',
    primaryColor: '#8b5cf6',
    captainName: 'Pranav Kulkarni',
    captainEmployeeId: 'EMP004',
  },
];

const PLAYERS: Array<[string, string, string, string, string]> = [
  // 8 GOLD
  ['Arun Kumar', 'GOLD', 'ALL_ROUNDER', 'Right-hand bat', 'Right-arm medium'],
  ['Vikram Nair', 'GOLD', 'BATSMAN', 'Left-hand bat', ''],
  ['Surya Prakash', 'GOLD', 'ALL_ROUNDER', 'Right-hand bat', 'Right-arm fast'],
  ['Nikhil Verma', 'GOLD', 'WICKETKEEPER', 'Right-hand bat', ''],
  ['Gautam Reddy', 'GOLD', 'BOWLER', 'Right-hand bat', 'Left-arm fast'],
  ['Abhishek Joshi', 'GOLD', 'BATSMAN', 'Right-hand bat', 'Right-arm offbreak'],
  ['Manish Tiwari', 'GOLD', 'ALL_ROUNDER', 'Left-hand bat', 'Left-arm orthodox'],
  ['Devansh Kapoor', 'GOLD', 'BOWLER', 'Right-hand bat', 'Right-arm fast'],
  // 8 SILVER
  ['Bala Murugan', 'SILVER', 'BATSMAN', 'Right-hand bat', ''],
  ['Chetan Chauhan', 'SILVER', 'BOWLER', 'Right-hand bat', 'Right-arm medium'],
  ['Dinesh Karthick', 'SILVER', 'WICKETKEEPER', 'Right-hand bat', ''],
  ['Farhan Siddiqui', 'SILVER', 'ALL_ROUNDER', 'Left-hand bat', 'Left-arm orthodox'],
  ['Hemant Soni', 'SILVER', 'BATSMAN', 'Left-hand bat', ''],
  ['Ishaan Bhatia', 'SILVER', 'ALL_ROUNDER', 'Right-hand bat', 'Right-arm medium'],
  ['Jatin Arora', 'SILVER', 'BOWLER', 'Right-hand bat', 'Right-arm fast'],
  ['Lokesh Kannan', 'SILVER', 'WICKETKEEPER', 'Right-hand bat', ''],
  // 8 BRONZE
  ['Sandeep Acharya', 'BRONZE', 'BATSMAN', 'Right-hand bat', ''],
  ['Tushar Deshpande', 'BRONZE', 'BOWLER', 'Right-hand bat', 'Right-arm medium'],
  ['Uday Kiran', 'BRONZE', 'ALL_ROUNDER', 'Right-hand bat', 'Right-arm offbreak'],
  ['Vinod Kambli', 'BRONZE', 'WICKETKEEPER', 'Left-hand bat', ''],
  ['Yogeshwar Dutt', 'BRONZE', 'BATSMAN', 'Right-hand bat', ''],
  ['Akash Deep', 'BRONZE', 'BOWLER', 'Right-hand bat', 'Right-arm fast'],
  ['Bhavesh Shah', 'BRONZE', 'BATSMAN', 'Left-hand bat', ''],
  ['Chirag Jain', 'BRONZE', 'ALL_ROUNDER', 'Right-hand bat', 'Right-arm legbreak'],
  // 4 MENTOR
  ['Rajesh Menon', 'MENTOR', 'ALL_ROUNDER', 'Right-hand bat', 'Right-arm offbreak'],
  ['Suresh Raina M', 'MENTOR', 'BATSMAN', 'Left-hand bat', 'Right-arm offbreak'],
  ['Venkatesh Prasad', 'MENTOR', 'BOWLER', 'Right-hand bat', 'Right-arm medium'],
  ['Anil Kumble S', 'MENTOR', 'BOWLER', 'Right-hand bat', 'Right-arm legbreak'],
];

async function main() {
  await prisma.auctionBid.deleteMany({});
  await prisma.auctionResult.deleteMany({});
  await prisma.teamMember.deleteMany({});
  await prisma.player.deleteMany({});
  await prisma.team.deleteMany({});
  await prisma.playerCategoryConfig.deleteMany({});

  for (const code of PLAYER_CATEGORIES) {
    const def = CATEGORY_DEFAULTS[code];
    await prisma.playerCategoryConfig.create({
      data: {
        code,
        name: def.name,
        description: def.description,
        defaultBasePrice: def.defaultBasePrice,
        colorHex: def.colorHex,
        sortOrder: def.sortOrder,
      },
    });
  }

  await prisma.auctionSetting.upsert({
    where: { id: 'default' },
    update: {
      categorySequenceJson: JSON.stringify(['GOLD', 'SILVER', 'BRONZE', 'MENTOR']),
    },
    create: { id: 'default' },
  });

  await prisma.teamComposition.upsert({
    where: { id: 'default' },
    update: {
      totalTeamSize: 8,
      captainCount: 1,
      mentorCount: 1,
      goldCount: 2,
      silverCount: 2,
      bronzeCount: 2,
      categoryQuotasJson: JSON.stringify({
        GOLD: 2,
        SILVER: 2,
        BRONZE: 2,
        MENTOR: 1,
      }),
      isLocked: false,
    },
    create: { id: 'default' },
  });

  await prisma.auctionSession.upsert({
    where: { id: 'active' },
    update: {
      status: 'NOT_STARTED',
      currentPlayerId: null,
      currentHighestBid: null,
      currentHighestTeamId: null,
      biddingActive: false,
      lastEventType: null,
      lastEventPayloadJson: null,
      startedAt: null,
      completedAt: null,
    },
    create: {
      id: 'active',
      tournamentName: 'Company Premier League',
      status: 'NOT_STARTED',
    },
  });

  for (const t of TEAMS) {
    const team = await prisma.team.create({
      data: {
        ...t,
        initialBudget: 1000,
        remainingBudget: 1000,
      },
    });
    await prisma.teamMember.create({
      data: {
        teamId: team.id,
        memberName: t.captainName,
        employeeId: t.captainEmployeeId,
        memberType: 'CAPTAIN',
        category: 'CAPTAIN',
        cricketRole: 'CAPTAIN',
        purchasePrice: 0,
      },
    });
  }

  let idx = 1;
  for (const [name, category, role, battingStyle, bowlingStyle] of PLAYERS) {
    const basePrice =
      CATEGORY_DEFAULTS[category as keyof typeof CATEGORY_DEFAULTS]
        .defaultBasePrice;
    await prisma.player.create({
      data: {
        playerCode: `CPL-${String(idx).padStart(3, '0')}`,
        employeeId: `EMP${String(100 + idx).padStart(3, '0')}`,
        name,
        category,
        role,
        battingStyle: battingStyle || null,
        bowlingStyle: bowlingStyle || null,
        basePrice,
        status: 'AVAILABLE',
        auctionOrder: idx,
      },
    });
    idx++;
  }

  console.log(
    'SEED_4X8_DONE:',
    JSON.stringify({
      teams: await prisma.team.count(),
      captains: await prisma.teamMember.count({ where: { memberType: 'CAPTAIN' } }),
      auctionablePlayers: await prisma.player.count(),
      totalParticipants:
        (await prisma.teamMember.count({ where: { memberType: 'CAPTAIN' } })) +
        (await prisma.player.count()),
    }),
  );
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
