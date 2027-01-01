// A matching profile and live status are also required by the host.
export function startSupported(type,model) {
  if (type==='creality') return /^(?:Creality )?K1(?:C| SE| Max)?(?: 20\d\d)?(?:_CFS-C)?$/i.test(model||'')
  return ['moonraker','octoprint','prusalink'].includes(type)
}
