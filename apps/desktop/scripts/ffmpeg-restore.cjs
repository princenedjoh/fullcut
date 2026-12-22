/** electron-builder `afterAllArtifactBuild` hook: put back the ffmpeg for this machine. */
const { useTarget } = require("./ffmpeg-for-target.cjs")

exports.default = async function afterAllArtifactBuild() {
    await useTarget(process.platform, process.arch)
    return []
}
