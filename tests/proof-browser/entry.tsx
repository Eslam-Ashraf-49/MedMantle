import '../../app/globals.css'
import { createRoot } from 'react-dom/client'
import PatientBookProof from '../../app/patient-book-proof/patient-book-proof'
createRoot(document.getElementById('root')!).render(<PatientBookProof tenantId="tenant-a" branchId="branch-a" />)
