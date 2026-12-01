// @ts-check
import { packageConfig } from '@uai/tooling/eslint'

export default packageConfig().append({ ignores: ['.nitro/', '.output/'] })
