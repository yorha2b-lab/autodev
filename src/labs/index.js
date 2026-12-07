module.exports = accessPoint => {

    const labs = {}

    const { prdDoc, apiDoc, remains, needMock, proxyTarget, enableAutoAlignment } = accessPoint.logistics.supporter.getConfig()

    if (prdDoc) {
        labs.twins = require('./twins')(accessPoint)
    }

    if (remains) {
        labs.scout = require('./scout')(accessPoint)
    }

    if (!needMock && proxyTarget && enableAutoAlignment) {
        labs.tower = require('./tower')(accessPoint)
    }

    if (apiDoc && enableAutoAlignment) {
        labs.council = require('./council')(accessPoint)
    }

    return labs
}