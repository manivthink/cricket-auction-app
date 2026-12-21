import { PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { CATEGORY_DEFAULTS, PLAYER_CATEGORIES } from '../src/common/constants';

const prisma = new PrismaClient();

const TEAMS_DATA = [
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
  {
    teamCode: 'TM-05',
    name: 'Power Hitters',
    primaryColor: '#10b981',
    captainName: 'Anirudh Sharma',
    captainEmployeeId: 'EMP005',
  },
  {
    teamCode: 'TM-06',
    name: 'Cricket Titans',
    primaryColor: '#3b82f6',
    captainName: 'Deepak Menon',
    captainEmployeeId: 'EMP006',
  },
  {
    teamCode: 'TM-07',
    name: 'Metro Mavericks',
    primaryColor: '#ec4899',
    captainName: 'Harish Iyer',
    captainEmployeeId: 'EMP007',
  },
  {
    teamCode: 'TM-08',
    name: 'Velocity Vipers',
    primaryColor: '#f97316',
    captainName: 'Varun Krishnan',
    captainEmployeeId: 'EMP008',
  },
];

const GOLD_PLAYERS = [
  ['Arun Kumar', 'ALL_ROUNDER', 'Right-hand bat', 'Right-arm medium'],
  ['Vikram Nair', 'BATSMAN', 'Left-hand bat', ''],
  ['Surya Prakash', 'ALL_ROUNDER', 'Right-hand bat', 'Right-arm fast'],
  ['Nikhil Verma', 'WICKETKEEPER', 'Right-hand bat', ''],
  ['Gautam Reddy', 'BOWLER', 'Right-hand bat', 'Left-arm fast'],
  ['Abhishek Joshi', 'BATSMAN', 'Right-hand bat', 'Right-arm offbreak'],
  ['Manish Tiwari', 'ALL_ROUNDER', 'Left-hand bat', 'Left-arm orthodox'],
  ['Raghavendra Patel', 'BOWLER', 'Right-hand bat', 'Right-arm legbreak'],
  ['Tarun Malhotra', 'BATSMAN', 'Right-hand bat', ''],
  ['Kiran Shetty', 'WICKETKEEPER', 'Left-hand bat', ''],
  ['Ashwin Sundaram', 'ALL_ROUNDER', 'Right-hand bat', 'Right-arm offbreak'],
  ['Devansh Kapoor', 'BOWLER', 'Right-hand bat', 'Right-arm fast'],
  ['Naveen Babu', 'BATSMAN', 'Left-hand bat', ''],
  ['Yashwanth Gowda', 'ALL_ROUNDER', 'Right-hand bat', 'Right-arm medium'],
  ['Shreyas Hegde', 'BOWLER', 'Right-hand bat', 'Left-arm medium'],
  ['Aditya Sengupta', 'BATSMAN', 'Right-hand bat', ''],
];

const SILVER_PLAYERS = [
  ['Bala Murugan', 'BATSMAN', 'Right-hand bat', ''],
  ['Chetan Chauhan', 'BOWLER', 'Right-hand bat', 'Right-arm medium'],
  ['Dinesh Karthick', 'WICKETKEEPER', 'Right-hand bat', ''],
  ['Farhan Siddiqui', 'ALL_ROUNDER', 'Left-hand bat', 'Left-arm orthodox'],
  ['Gopalakrishnan R', 'BOWLER', 'Right-hand bat', 'Right-arm offbreak'],
  ['Hemant Soni', 'BATSMAN', 'Left-hand bat', ''],
  ['Ishaan Bhatia', 'ALL_ROUNDER', 'Right-hand bat', 'Right-arm medium'],
  ['Jatin Arora', 'BOWLER', 'Right-hand bat', 'Right-arm fast'],
  ['Kishore Kumar', 'BATSMAN', 'Right-hand bat', ''],
  ['Lokesh Kannan', 'WICKETKEEPER', 'Right-hand bat', ''],
  ['Mayank Agarwal', 'ALL_ROUNDER', 'Left-hand bat', 'Right-arm medium'],
  ['Nitin Gadkari', 'BOWLER', 'Right-hand bat', 'Left-arm medium'],
  ['Omkar Sawant', 'BATSMAN', 'Right-hand bat', ''],
  ['Pankaj Tripathi', 'ALL_ROUNDER', 'Right-hand bat', 'Right-arm legbreak'],
  ['Qasim Ali', 'BOWLER', 'Left-hand bat', 'Left-arm fast'],
  ['Rishabh Sinha', 'BATSMAN', 'Left-hand bat', ''],
];

const BRONZE_PLAYERS = [
  ['Sandeep Acharya', 'BATSMAN', 'Right-hand bat', ''],
  ['Tushar Deshpande', 'BOWLER', 'Right-hand bat', 'Right-arm medium'],
  ['Uday Kiran', 'ALL_ROUNDER', 'Right-hand bat', 'Right-arm offbreak'],
  ['Vinod Kambli', 'WICKETKEEPER', 'Left-hand bat', ''],
  ['Wasim Akram K', 'BOWLER', 'Left-hand bat', 'Left-arm fast'],
  ['Yogeshwar Dutt', 'BATSMAN', 'Right-hand bat', ''],
  ['Zubin Mehta', 'ALL_ROUNDER', 'Right-hand bat', 'Right-arm medium'],
  ['Akash Deep', 'BOWLER', 'Right-hand bat', 'Right-arm fast'],
  ['Bhavesh Shah', 'BATSMAN', 'Left-hand bat', ''],
  ['Chirag Jain', 'ALL_ROUNDER', 'Right-hand bat', 'Right-arm legbreak'],
  ['Darshan Raval', 'BOWLER', 'Right-hand bat', 'Right-arm medium'],
  ['Eshwar Prasad', 'WICKETKEEPER', 'Right-hand bat', ''],
  ['Faisal Khan', 'BATSMAN', 'Right-hand bat', ''],
  ['Girish Karnad', 'BOWLER', 'Left-hand bat', 'Left-arm orthodox'],
  ['Harsha Bhogle', 'ALL_ROUNDER', 'Right-hand bat', 'Right-arm offbreak'],
  ['Irfan Pathan P', 'BOWLER', 'Left-hand bat', 'Left-arm medium'],
];

const MENTOR_PLAYERS = [
  ['Rajesh Menon', 'ALL_ROUNDER', 'Right-hand bat', 'Right-arm offbreak'],
  ['Suresh Raina M', 'BATSMAN', 'Left-hand bat', 'Right-arm offbreak'],
  ['Venkatesh Prasad', 'BOWLER', 'Right-hand bat', 'Right-arm medium'],
  ['Anil Kumble S', 'BOWLER', 'Right-hand bat', 'Right-arm legbreak'],
  ['Ravi Shastri V', 'ALL_ROUNDER', 'Right-hand bat', 'Left-arm orthodox'],
  ['Murali Vijay K', 'BATSMAN', 'Right-hand bat', ''],
  ['Parthiv Patel R', 'WICKETKEEPER', 'Left-hand bat', ''],
  ['Zaheer Khan M', 'BOWLER', 'Right-hand bat', 'Left-arm fast'],
];

async function main() {
  const username = process.env.ADMIN_USERNAME || 'operator';
  const password = process.env.ADMIN_PASSWORD || 'Auction@2026';
  const displayName = process.env.ADMIN_NAME || 'Auction Operator';
  const passwordHash = await bcrypt.hash(password, 10);

  await prisma.user.upsert({
    where: { username },
    update: { passwordHash, displayName, role: 'OPERATOR' },
    create: { username, passwordHash, displayName, role: 'OPERATOR' },
  });

  await prisma.auctionSetting.upsert({
    where: { id: 'default' },
    update: {},
    create: { id: 'default' },
  });

  await prisma.teamComposition.upsert({
    where: { id: 'default' },
    update: {},
    create: { id: 'default' },
  });

  for (const code of PLAYER_CATEGORIES) {
    const def = CATEGORY_DEFAULTS[code];
    await prisma.playerCategoryConfig.upsert({
      where: { code },
      update: {},
      create: {
        code,
        name: def.name,
        description: def.description,
        defaultBasePrice: def.defaultBasePrice,
        colorHex: def.colorHex,
        sortOrder: def.sortOrder,
      },
    });
  }

  await prisma.auctionSession.upsert({
    where: { id: 'active' },
    update: {},
    create: {
      id: 'active',
      tournamentName: 'Company Premier League',
      status: 'NOT_STARTED',
    },
  });

  const existingTeams = await prisma.team.count();
  if (existingTeams === 0) {
    for (const t of TEAMS_DATA) {
      const created = await prisma.team.create({
        data: {
          ...t,
          initialBudget: 1000,
          remainingBudget: 1000,
        },
      });
      await prisma.teamMember.create({
        data: {
          teamId: created.id,
          memberName: t.captainName,
          employeeId: t.captainEmployeeId,
          memberType: 'CAPTAIN',
          category: 'CAPTAIN',
          cricketRole: 'CAPTAIN',
          purchasePrice: 0,
        },
      });
    }
  }

  const existingPlayers = await prisma.player.count();
  if (existingPlayers === 0) {
    let idx = 1;
    const insertBatch = async (
      list: string[][],
      category: keyof typeof CATEGORY_DEFAULTS,
    ) => {
      const basePrice = CATEGORY_DEFAULTS[category].defaultBasePrice;
      for (const [name, role, battingStyle, bowlingStyle] of list) {
        const playerCode = `CPL-${String(idx).padStart(3, '0')}`;
        const employeeId = `EMP${String(100 + idx).padStart(3, '0')}`;
        await prisma.player.create({
          data: {
            playerCode,
            employeeId,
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
    };

    await insertBatch(GOLD_PLAYERS, 'GOLD');
    await insertBatch(SILVER_PLAYERS, 'SILVER');
    await insertBatch(BRONZE_PLAYERS, 'BRONZE');
    await insertBatch(MENTOR_PLAYERS, 'MENTOR');
  }

  console.log('Seed completed: 1 Operator, 8 Teams (with Captains), 56 Players.');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
