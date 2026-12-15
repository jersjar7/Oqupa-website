import { useRef } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import { useListingFormStore } from '@/stores/listingFormStore'
import { Spinner } from '@/app/components/ui'
import WizardProgress from '../components/WizardProgress'
import WizardStep1 from '../components/WizardStep1'
import WizardStep2 from '../components/WizardStep2'
import WizardStep3 from '../components/WizardStep3'
import WizardStep4 from '../components/WizardStep4'
import WizardStep5 from '../components/WizardStep5'
import { useScrollTopOnPageChange } from '../useWizardPageChange'
import { useEditPrefill } from '../useEditPrefill'

const stepVariants = {
  initial: (direction: number) => ({
    opacity: 0,
    x: direction * 50,
  }),
  animate: {
    opacity: 1,
    x: 0,
  },
  exit: (direction: number) => ({
    opacity: 0,
    x: direction * -50,
  }),
}

export default function EditListingPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { step, direction } = useListingFormStore()
  const { result, isLoading, error, initialized } = useEditPrefill(id)
  const top = useRef<HTMLDivElement>(null)
  useScrollTopOnPageChange(step, top)

  if (isLoading) {
    return (
      <div className="flex flex-1 items-center justify-center">
        <Spinner size="lg" />
      </div>
    )
  }

  if (error || !result) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-4">
        <p className="text-error">No se pudo cargar la publicación</p>
        <button
          onClick={() => navigate('/app')}
          className="text-base text-secondary hover:text-secondary-hover"
        >
          Volver al dashboard
        </button>
      </div>
    )
  }

  if (!initialized) {
    return (
      <div className="flex flex-1 items-center justify-center">
        <Spinner size="lg" />
      </div>
    )
  }

  return (
    <div ref={top} className="mx-auto w-full max-w-2xl px-4 py-8 sm:px-6">
      <h1 className="font-serif text-[28px] font-normal text-text-primary">
        Editar publicación
      </h1>
      <p className="mt-1 text-base text-text-secondary">
        Modifica los datos de tu propiedad
      </p>

      <div className="mt-8">
        <WizardProgress currentStep={step} />

        <AnimatePresence mode="wait" custom={direction}>
          <motion.div
            key={step}
            custom={direction}
            variants={stepVariants}
            initial="initial"
            animate="animate"
            exit="exit"
            transition={{ duration: 0.25, ease: 'easeInOut' }}
          >
            {step === 1 && <WizardStep1 />}
            {step === 2 && <WizardStep2 />}
            {step === 3 && <WizardStep3 />}
            {step === 4 && <WizardStep4 />}
            {step === 5 && <WizardStep5 />}
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  )
}
