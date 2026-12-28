module.exports = bunker => {

    const fs = require('fs')
    const path = require('path')
    const chokidar = require('chokidar')
    const commander = require('../headquarters/commander')(bunker)

    const bunkerDir = path.join(process.cwd(), 'bunker')
    const missionDir = path.join(bunkerDir, 'mission')
    const IMAGE_EXTS = new Set(['.png', '.jpg', '.jpeg', '.webp'])

    if (!fs.existsSync(missionDir)) {
        fs.mkdirSync(missionDir, { recursive: true })
    }

    const settingObserver = chokidar.watch(bunkerDir, {
        depth: 0,
        persistent: true,
        ignoreInitial: true,
        awaitWriteFinish: { stabilityThreshold: 200, pollInterval: 50 },
    })

    const missionObserver = chokidar.watch(missionDir, {
        persistent: true,
        ignoreInitial: true,
        ignored: filePath => path.basename(filePath).startsWith('.'),
        awaitWriteFinish: { stabilityThreshold: 500, pollInterval: 100 },
    })

    const onMissionFile = filePath => {
        if (!IMAGE_EXTS.has(path.extname(filePath).toLowerCase())) return
        try {
            if (!fs.existsSync(filePath) || fs.statSync(filePath).size === 0) return
        } catch {
            return
        }
        commander.receive({ input: filePath })
    }

    missionObserver.on('add', onMissionFile)
    missionObserver.on('error', () => { })

    let rebootTimer = null
    const debouncedReboot = file => {
        if (path.basename(file) !== 'config.js') return
        clearTimeout(rebootTimer)
        rebootTimer = setTimeout(() => {
            Promise.resolve(bunker.reboot()).catch(() => { })
        }, 300)
    }

    settingObserver.on('change', debouncedReboot)
    settingObserver.on('add', debouncedReboot)
    settingObserver.on('error', () => { })

    return {
        close: () => Promise.allSettled([
            settingObserver.close(),
            missionObserver.close(),
        ]),
    }
}