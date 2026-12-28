module.exports = () => {

    const fs = require('fs')
    const path = require('path')
    const dotenv = require('dotenv')
    const OpenAI = require('openai')

    const pkgEnv = path.resolve(__dirname, '../../.env')
    const localEnv = path.resolve(process.cwd(), 'bunker', '.env')

    if (fs.existsSync(pkgEnv)) dotenv.config({ quiet: true, path: pkgEnv })
    if (fs.existsSync(localEnv)) dotenv.config({ quiet: true, path: localEnv, override: true })

    const apiKey = process.env.API_KEY?.trim() || 'BUNKER_DUMMY_KEY'
    const baseURL = process.env.BASE_URL?.trim() || undefined

    return new OpenAI({ apiKey, baseURL, maxRetries: 1, timeout: Number(process.env.LLM_TIMEOUT) || 90 * 1000 })
}