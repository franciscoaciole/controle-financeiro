// Contrato compartilhado com o frontend (../../../shared/contracts.mjs),
// montado com o zod do backend. O Node 24 carrega o .mjs com require().
const { z } = require('zod');
const shared = require('../../../shared/contracts.mjs');

const contracts = shared.buildContracts(z);

module.exports = { ...contracts, shared, firstError: shared.firstError };
