module.exports = ({ yorha, dialog, logistics, constitution }) => {

    const fs = require('fs')
    const sharp = require('sharp')

    const { sleep } = logistics.presenter
    const { FRONTEND_ENGINEER } = constitution.system
    const { textModel, visionModel } = logistics.supporter.getConfig()

    const openAI = require('./client')()
    const askAI = require('./protocol')({ yorha, sleep, dialog, openAI })

    const askText = content => askAI({
        model: textModel,
        messages: [
            { role: 'system', content: FRONTEND_ENGINEER },
            { role: 'user', content }
        ]
    })

    return {
        askAI,
        simulation: ({ columns, fileName }) => askText(constitution.simulation({ columns, fileName })),
        similarity: ({ fileName, english }) => askText(constitution.similarity({ fileName, english })),
        council: ({ bunkerAnchors, realApis }) => askText(constitution.council({ bunkerAnchors, realApis })),
        reconciler: ({ responseStr, resourceStr }) => askText(constitution.reconciler({ responseStr, resourceStr })),
        maintain: ({ prdText, moduleName, moduleCodeView }) => askText(constitution.maintain({ prdText, moduleName, moduleCodeView })),

        replicate: async ({ schema, prompt, filePath }) => {
            if (!filePath || !fs.existsSync(filePath)) {
                throw new Error(`Image file not found: ${filePath}`)
            }

            const compressedBuffer = await sharp(filePath)
                .flatten({ background: '#ffffff' })
                .resize(1280, null, { withoutEnlargement: true })
                .jpeg({ quality: 80 })
                .toBuffer()
            const base64Image = compressedBuffer.toString('base64')

            return askAI({
                model: visionModel,
                messages: [
                    { role: 'system', content: FRONTEND_ENGINEER },
                    {
                        role: 'user',
                        content: [
                            { type: 'text', text: prompt },
                            { type: 'image_url', image_url: { url: `data:image/jpeg;base64,${base64Image}` } }
                        ]
                    }
                ],
                response_format: schema
                    ? { type: 'json_schema', json_schema: { strict: true, ...schema } }
                    : { type: 'json_object' }
            })
        },
    }
}