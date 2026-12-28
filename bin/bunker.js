#!/usr/bin/env node
const fs = require('fs')
const path = require('path')
const chalk = require('chalk')
const pkg = require('../package.json')
const { program } = require('commander')
const locale = Intl.DateTimeFormat().resolvedOptions().locale?.toUpperCase() || 'EN-US'

const { matchDialog, terminalCollapse } = require('../src/logistics/presenter')

let isTerminating = false
const recruiter = require('../src/headquarters/recruiter')
const dialogues = recruiter(path.join(__dirname, '../src/dialogues'))
const dialog = matchDialog(locale, dialogues) ?? dialogues['EN-US']

program
    .version(pkg.version)
    .description(dialog.bunker.desc)

program.option('-t, --template <type>', dialog.bunker.argDesc, 'react')

program
    .command('init')
    .description(dialog.bunker.initDesc)
    .action(() => {

        const equipments = []
        const root = process.cwd()
        const { template } = program.opts()
        const { getConfig, collectFiles } = require('../src/logistics/supporter')

        const builderPath = path.join(__dirname, `../src/workshop/${template}/builder`)
        const hasBuilder = Boolean(template?.trim()) && (fs.existsSync(`${builderPath}.js`) || fs.existsSync(path.join(builderPath, 'index.js')))
        if (!hasBuilder) {
            console.log(chalk.red(dialog.bunker.frameworkNotSupported(template)))
            return
        }

        const { hbsDir, hooksDir, utilsDir, componentsDir } = getConfig()
        const workshop = path.join(__dirname, `../src/workshop/${template}`)
        const quartermaster = require('../src/headquarters/quartermaster')({ dialog })

        if (!hbsDir) {
            equipments.push(...collectFiles(path.join(workshop, 'kit'), utilsDir && path.join(root, utilsDir)))
            equipments.push(...collectFiles(path.join(workshop, 'extensions'), hooksDir && path.join(root, hooksDir)))
            equipments.push(...collectFiles(path.join(workshop, 'standardParts'), componentsDir && path.join(root, componentsDir)))
        }

        const outpost = {
            dirs: [`${path.join(root, 'bunker', 'mission')}`],
            files: [
                ...equipments,
                { from: path.join(__dirname, `../.env.example`), to: `${path.join(root, 'bunker', '.env')}`, exist: 'envCheck', success: 'envCopy' },
                { from: path.join(__dirname, `../config.js`), to: `${path.join(root, 'bunker', 'config.js')}`, exist: 'configCheck', success: 'configCopy' }
            ]
        }
        Object.entries(outpost).forEach(([type, items]) => items.forEach(quartermaster[type]))
        const bunkerCmd = chalk.yellow(`"bunker": "bunker boot"`)
        console.log(chalk.cyan(dialog.bunker.initComplete(bunkerCmd)))
    })

program
    .command('boot')
    .alias('start')
    .description(dialog.bunker.bootDesc)
    .action(async () => {

        const bunkerDir = path.join(process.cwd(), 'bunker')
        if (!fs.existsSync(bunkerDir)) {
            const initCmd = chalk.yellow('bunker init')
            console.log(chalk.yellow(dialog.bunker.noBunkerDir(initCmd)))
            return
        }

        const bunker = require('../src/awakening')
        const result = await bunker.init(program.opts(), dialog, pkg.version, locale)
        if (!result) {
            return
        }
        require('../src/headquarters/observer')(bunker)

        const shutdown = async () => {
            if (isTerminating) return
            isTerminating = true
            process.stdout.write('\r\x1b[K')
            try {
                const currentBunker = bunker.get()
                currentBunker.yorha.commander.report(dialog.bunker.systemOffline, 'gray')
                const destroyTasks = Object.values(currentBunker.labs || {}).filter(lab => typeof lab?.destroy === 'function').map(lab => Promise.resolve(lab.destroy()))
                await Promise.race([Promise.allSettled(destroyTasks), new Promise(r => setTimeout(r, 1500))])
                await terminalCollapse(500, dialog, currentBunker)
            } catch (e) {
                process.exit(0)
            }
        }
        process.on('SIGINT', shutdown)
        process.on('SIGTERM', shutdown)
    })

program.parse(process.argv)