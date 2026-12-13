// npm run migrate:rounds: move the old interview rounds in MONGODB_URI (.env) into interview events
// (data/migrateInterviewRounds.js). Run it once on the team's database. It keeps everyone's data and
// is safe to run again.
import 'dotenv/config'
import { connectToDatabase, disconnectFromDatabase } from '../db.js'
import { migrateInterviewRounds } from '../data/migrateInterviewRounds.js'

try {
  const connection = await connectToDatabase()
  const counts = await migrateInterviewRounds()
  console.log(
    `Database "${connection.name}": moved ${counts.rounds} interview rounds from ${counts.applications} applications ` +
      `(${counts.eventsCreated} new interview events, ${counts.eventsUpdated} existing events updated).`,
  )
  if (counts.roundsWithoutDate > 0) {
    console.log(`${counts.roundsWithoutDate} rounds had no date, so their events use the application date.`)
  }
} catch (error) {
  console.error(`Migration failed: ${error.message}`)
  process.exitCode = 1
} finally {
  await disconnectFromDatabase()
}
