/**
 * Prisma seed — AI Bid Assistant
 *
 * Creates representative records for every model in schema.prisma:
 *   User          — 2 records
 *   ServiceItem   — 4 records  (2 per user)
 *   Proposal      — 4 records  (2 per user, various statuses)
 *   ProposalLine  — 8 records  (2 per proposal)
 *
 * Run:   npx prisma db seed
 * (requires DATABASE_URL to be set in .env)
 */

import { PrismaClient, ProposalStatus } from '@prisma/client'
import { PrismaPg } from '@prisma/adapter-pg'

const connectionString = process.env['DATABASE_URL'] ?? ''
const adapter = new PrismaPg({ connectionString })
const prisma = new PrismaClient({ adapter })

async function main() {
  console.log('Seeding database…')

  // ------------------------------------------------------------------
  // Users
  // ------------------------------------------------------------------
  const user1 = await prisma.user.upsert({
    where: { clerkId: 'seed_clerk_user_1' },
    update: {},
    create: {
      clerkId: 'seed_clerk_user_1',
    },
  })

  const user2 = await prisma.user.upsert({
    where: { clerkId: 'seed_clerk_user_2' },
    update: {},
    create: {
      clerkId: 'seed_clerk_user_2',
    },
  })

  console.log(`Users: ${user1.id}, ${user2.id}`)

  // ------------------------------------------------------------------
  // ServiceItems
  // ------------------------------------------------------------------
  const item1 = await prisma.serviceItem.upsert({
    where: { id: 'seed_item_1' },
    update: {},
    create: {
      id: 'seed_item_1',
      userId: user1.id,
      name: 'Web Development — hourly',
      description: 'Frontend and backend development work',
      basePrice: 150,
      currency: 'PLN',
      active: true,
    },
  })

  const item2 = await prisma.serviceItem.upsert({
    where: { id: 'seed_item_2' },
    update: {},
    create: {
      id: 'seed_item_2',
      userId: user1.id,
      name: 'Design Consultation',
      basePrice: 200,
      currency: 'PLN',
      active: true,
    },
  })

  const item3 = await prisma.serviceItem.upsert({
    where: { id: 'seed_item_3' },
    update: {},
    create: {
      id: 'seed_item_3',
      userId: user2.id,
      name: 'SEO Audit',
      description: 'Full website SEO analysis report',
      basePrice: 800,
      currency: 'PLN',
      active: true,
    },
  })

  const item4 = await prisma.serviceItem.upsert({
    where: { id: 'seed_item_4' },
    update: {},
    create: {
      id: 'seed_item_4',
      userId: user2.id,
      name: 'Content Writing — per page',
      basePrice: 120,
      currency: 'PLN',
      active: false,
    },
  })

  console.log(`ServiceItems: ${item1.id}, ${item2.id}, ${item3.id}, ${item4.id}`)

  // ------------------------------------------------------------------
  // Proposals
  // ------------------------------------------------------------------
  const proposal1 = await prisma.proposal.upsert({
    where: { id: 'seed_proposal_1' },
    update: {},
    create: {
      id: 'seed_proposal_1',
      userId: user1.id,
      clientName: 'Acme Corp',
      date: new Date('2026-06-01'),
      description: 'Website redesign project',
      status: ProposalStatus.DRAFT,
    },
  })

  const proposal2 = await prisma.proposal.upsert({
    where: { id: 'seed_proposal_2' },
    update: {},
    create: {
      id: 'seed_proposal_2',
      userId: user1.id,
      clientName: 'Beta Ltd',
      date: new Date('2026-05-15'),
      status: ProposalStatus.SENT,
    },
  })

  const proposal3 = await prisma.proposal.upsert({
    where: { id: 'seed_proposal_3' },
    update: {},
    create: {
      id: 'seed_proposal_3',
      userId: user2.id,
      clientName: 'Gamma S.A.',
      date: new Date('2026-05-20'),
      description: 'SEO campaign Q3',
      status: ProposalStatus.ACCEPTED,
    },
  })

  const proposal4 = await prisma.proposal.upsert({
    where: { id: 'seed_proposal_4' },
    update: {},
    create: {
      id: 'seed_proposal_4',
      userId: user2.id,
      clientName: 'Delta sp. z o.o.',
      date: new Date('2026-04-01'),
      status: ProposalStatus.EXPIRED,
    },
  })

  console.log(
    `Proposals: ${proposal1.id}, ${proposal2.id}, ${proposal3.id}, ${proposal4.id}`
  )

  // ------------------------------------------------------------------
  // ProposalLines
  // ------------------------------------------------------------------
  const line1 = await prisma.proposalLine.upsert({
    where: { id: 'seed_line_1' },
    update: {},
    create: {
      id: 'seed_line_1',
      proposalId: proposal1.id,
      serviceItemId: item1.id,
      name: 'Web Development — hourly',
      basePrice: 150,
      quantity: 20,
    },
  })

  const line2 = await prisma.proposalLine.upsert({
    where: { id: 'seed_line_2' },
    update: {},
    create: {
      id: 'seed_line_2',
      proposalId: proposal1.id,
      serviceItemId: item2.id,
      name: 'Design Consultation',
      basePrice: 200,
      overridePrice: 180,
      quantity: 2,
    },
  })

  const line3 = await prisma.proposalLine.upsert({
    where: { id: 'seed_line_3' },
    update: {},
    create: {
      id: 'seed_line_3',
      proposalId: proposal2.id,
      serviceItemId: item1.id,
      name: 'Web Development — hourly',
      basePrice: 150,
      quantity: 10,
    },
  })

  const line4 = await prisma.proposalLine.upsert({
    where: { id: 'seed_line_4' },
    update: {},
    create: {
      id: 'seed_line_4',
      proposalId: proposal2.id,
      name: 'Custom landing page',
      basePrice: 1500,
      quantity: 1,
    },
  })

  const line5 = await prisma.proposalLine.upsert({
    where: { id: 'seed_line_5' },
    update: {},
    create: {
      id: 'seed_line_5',
      proposalId: proposal3.id,
      serviceItemId: item3.id,
      name: 'SEO Audit',
      basePrice: 800,
      quantity: 1,
    },
  })

  const line6 = await prisma.proposalLine.upsert({
    where: { id: 'seed_line_6' },
    update: {},
    create: {
      id: 'seed_line_6',
      proposalId: proposal3.id,
      name: 'Monthly reporting',
      basePrice: 400,
      overridePrice: 350,
      quantity: 3,
    },
  })

  const line7 = await prisma.proposalLine.upsert({
    where: { id: 'seed_line_7' },
    update: {},
    create: {
      id: 'seed_line_7',
      proposalId: proposal4.id,
      serviceItemId: item3.id,
      name: 'SEO Audit',
      basePrice: 800,
      quantity: 1,
    },
  })

  const line8 = await prisma.proposalLine.upsert({
    where: { id: 'seed_line_8' },
    update: {},
    create: {
      id: 'seed_line_8',
      proposalId: proposal4.id,
      name: 'Keyword research',
      basePrice: 300,
      quantity: 1,
    },
  })

  console.log(
    `ProposalLines: ${line1.id}, ${line2.id}, ${line3.id}, ${line4.id}, ` +
      `${line5.id}, ${line6.id}, ${line7.id}, ${line8.id}`
  )

  console.log('Seeding complete.')
}

main()
  .catch((e) => {
    console.error(e)
    process.exit(1)
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
