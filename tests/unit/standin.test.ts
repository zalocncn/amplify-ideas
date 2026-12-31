import { memoryBackend, newWorld } from '../../src/data/memory'
import { rules } from '../backend/rules'

const world = newWorld()
let n = 0
rules(async tag => {
  const b = memoryBackend(world)
  await b.signUp(tag, `${tag}-${n++}@example.com`, 'correct horse battery')
  return b
})
