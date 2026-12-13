// The one place pages get data from. Import it as: import { api } from '../../api'
// Every function calls the Express back-end (httpApi.js).
import { httpApi } from './httpApi'

export const api = httpApi
