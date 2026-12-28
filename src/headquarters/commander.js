/**
 * YoRHa Bunker Construction System
 * This file is part of Bunker.
 * Bunker is free software: you can redistribute it and/or modify
 * it under the terms of the GNU Affero General Public License as
 * published by the Free Software Foundation, either version 3 of the
 * License, or (at your option) any later version.
 * (c) 2026 [yorha2b-lab]. Glory to Mankind.
 */

module.exports = bunker => {

    const fs = require('fs')

    const acp = bunker.get()
    const dispatcher = acp.headquarters.dispatcher(acp)
    dispatcher.onIdle(() => acp.yorha.commander.report(acp.dialog.bunker.systemStandby, 'gray'))

    const getUnits = () => Object.values(acp.units || {}).filter(u => u?.meta?.name && typeof u?.execute === 'function')

    return {
        receive: async mission => {
            if (!mission?.input) return
            dispatcher.add(async () => {
                let unit
                let spinner
                const failReport = msg => {
                    if (spinner) acp.yorha.commander.fail(spinner, msg)
                    else acp.yorha.commander.report(msg, 'red')
                }
                try {
                    if (!fs.existsSync(mission.input)) return

                    const units = getUnits()
                    if (acp.logistics.supporter.getConfig().useDemo) {
                        unit = units.find(u => u.meta.name === 'striker')
                    } else {
                        spinner = acp.yorha.commander.start(acp.dialog.bunker.detectedEnemy)
                        const result = await acp.llm.replicate({
                            filePath: mission.input,
                            prompt: acp.constitution.commander(units),
                        })
                        const caps = Array.isArray(result?.capabilities) ? result.capabilities : []
                        unit = units
                            .map(u => {
                                const unitCaps = Array.isArray(u.meta.capabilities) ? u.meta.capabilities : []
                                const score = unitCaps.filter(cap => caps.includes(cap)).reduce((sum, cap) => sum + (cap === 'vision' ? 1 : 10), 0)
                                return { unit: u, score }
                            })
                            .filter(item => item.score > 0)
                            .sort((a, b) => b.score - a.score)[0]?.unit

                        if (unit) {
                            acp.yorha.commander.success(spinner, acp.dialog.bunker.confirmEnemy)
                        }
                    }

                    if (!unit) {
                        failReport(acp.dialog.bunker.missionFailed)
                        return
                    }

                    await unit.execute(mission)
                } catch (error) {
                    failReport(acp.dialog.bunker.missionUnknown(error))
                }
            })
        }
    }
}