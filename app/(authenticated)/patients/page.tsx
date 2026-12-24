"use client";

import {useState, useMemo} from "react";
import Link from "next/link";
import {createColumnHelper} from "@tanstack/react-table";
import useSWR, {mutate} from "swr";
import {fetcher} from "@/lib/fetcher";
import type {Paginated} from "@/lib/pagination";
import {usePatientFilters} from "@/lib/hooks/usePatientFilters";
import Table from "@/app/components/ui/Table";
import Modal from "@/app/components/ui/Modal";
import CreatePatientModal from "./components/CreatePatientModal";
import EditPatientModal from "./components/EditPatientModal";
import ViewPatientModal from "./components/ViewPatientModal";
import {PencilSquareIcon, TrashIcon, EyeIcon, PlusIcon, DocumentDuplicateIcon} from "@heroicons/react/24/outline";
import {insuranceTypeLabel} from "@/lib/insurance";
import {useToast} from "@/app/contexts/ToastContext";
import PermissionDenied from "@/app/components/ui/PermissionDenied";
import AdmissionDetailsDrawer from "../admission/components/AdmissionDetailsDrawer";

interface Patient {
    id: number;
    firstname: string;
    lastname: string;
    gender: string;
    dob: string;
    maidenName: string;
    countryCode: string;
    phone: string;
    insuranceType: string;
    createdAt: string;
    updatedAt: string;
    currentAdmission: {
        id: number;
        admittedAt: string | null;
        wardName: string | null;
        bedNumber: string | null;
    } | null;
}


const columnHelper = createColumnHelper<Patient>();
const PAGE_SIZE = 10;

export default function PatientsPage() {
    const {filterState, setFilters, resetFilters, queryString} = usePatientFilters();

    // The page index belongs to one set of filters; changing a filter starts
    // again from the first page.
    const [pageState, setPageState] = useState({query: queryString, index: 0});
    const pageIndex = pageState.query === queryString ? pageState.index : 0;
    const pagedUrl = `/api/patients${queryString ? `${queryString}&` : "?"}page=${pageIndex + 1}&pageSize=${PAGE_SIZE}`;

    const {data, error, isLoading} = useSWR < Paginated < Patient >> (pagedUrl, fetcher, {keepPreviousData: true});
    const patients = data?.data ?? [];
    const pageCount = data ? Math.ceil(data.total / data.pageSize) : 0;
    const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
    const [isEditModalOpen, setIsEditModalOpen] = useState(false);
    const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
    const [selectedPatient, setSelectedPatient] = useState < Patient | null > (null);
    const [selectedPatientId, setSelectedPatientId] = useState < number | null > (null,);
    const [viewingAdmissionId, setViewingAdmissionId] = useState < number | null > (null);
    const {showToast} = useToast();

    const handleDeletePatient = async () => {
        if (!selectedPatient) 
            return;
        


        const response = await fetch(`/api/patients/${
            selectedPatient.id
        }`, {method: "DELETE"});

        if (! response.ok) {
            console.error("Failed to delete patient");
            showToast("Failed to delete patient", "error");
            return;
        }

        mutate((key) => typeof key === "string" && key.startsWith("/api/patients"), undefined, {
            revalidate: true
        },);
        setIsDeleteModalOpen(false);
        setSelectedPatient(null);
        showToast("Patient deleted successfully", "success");
    };

    const columns = useMemo(() => [
        columnHelper.accessor((row) => `${row.firstname} ${row.lastname}`, {
            id: "name",
            header: "Patient Name",
            cell: (info) => (
                <Link href={`/patients/${info.row.original.id}/history`}
                    className="font-medium text-blue-600 hover:text-blue-800 hover:underline">
                    {info.getValue()}
                </Link>
            )
        }),
        columnHelper.accessor("currentAdmission", {
            header: "Admission",
            cell: (info) => {
                const admission = info.getValue();
                if (!admission) 
                    return <span className="text-gray-400">—</span>;
                
                const location = [admission.wardName, admission.bedNumber && `Bed ${admission.bedNumber}`].filter(Boolean).join(" · ");
                return (
                    <button onClick={
                            () => setViewingAdmissionId(admission.id)
                        }
                        className="inline-flex flex-col items-start text-left group"
                        title="View admission details">
                        <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-xs font-medium bg-red-50 text-red-700 border border-red-200 group-hover:bg-red-100 transition-colors">
                            <span className="w-1.5 h-1.5 rounded-full bg-red-600"/>
                            On Admission
                        </span>
                        {
                        location && <span className="mt-0.5 text-xs text-gray-500">{location}</span>
                    } </button>
                );
            }
        }),
        columnHelper.accessor("gender", {
            header: "Gender",
            cell: (info) => info.getValue()
        }),
        columnHelper.accessor("dob", {
            header: "Date of Birth",
            cell: (info) => new Date(info.getValue()).toLocaleDateString()
        }),
        columnHelper.accessor("phone", {
            header: "Phone",
            cell: (info) => {
                const patient = info.row.original;
                return `${
                    patient.countryCode
                } ${
                    info.getValue()
                }`;
            }
        }),
        columnHelper.accessor("insuranceType", {
            header: "Insurance",
            cell: (info) => insuranceTypeLabel(info.getValue())
        }),
        columnHelper.accessor("createdAt", {
            header: "Created At",
            cell: (info) => new Date(info.getValue()).toLocaleDateString()
        }),

        columnHelper.display(
            {
                id: "actions",
                header: "Actions",
                cell: (props) => (
                    <div className="flex gap-2">
                        <button onClick={
                                () => {
                                    setSelectedPatientId(props.row.original.id);
                                }
                            }
                            className="p-1 text-blue-600 hover:text-blue-800 transition-colors"
                            title="View">
                            <EyeIcon className="w-5 h-5"/>
                        </button>
                        <button onClick={
                                () => {
                                    setSelectedPatient(props.row.original);
                                    setIsEditModalOpen(true);
                                }
                            }
                            className="p-1 text-yellow-600 hover:text-yellow-800 transition-colors"
                            title="Edit">
                            <PencilSquareIcon className="w-5 h-5"/>
                        </button>
                        <button onClick={
                                () => {
                                    setSelectedPatient(props.row.original);
                                    setIsDeleteModalOpen(true);
                                }
                            }
                            className="p-1 text-red-600 hover:text-red-800 transition-colors"
                            title="Delete">
                            <TrashIcon className="w-5 h-5"/>
                        </button>
                    </div>
                )
            }
        ),
    ], [],);

    // Check for permission error
    if (error && (error.message ?. includes("Forbidden") || error.message ?. includes("permission"))) {
        return <PermissionDenied moduleName="Patients"/>;
    }

    return (
        <div className="p-4 sm:p-6 max-w-7xl mx-auto">
            <div className="flex flex-wrap gap-3 justify-between items-center mb-6">
                <h1 className="text-2xl font-bold text-gray-900">Dashboard</h1>
            </div>

            {/* Search and Filter Controls */}
            <div className="mb-6 flex flex-col sm:flex-row gap-3">
                {/* Date Range Filters */}
                <div className="flex flex-wrap gap-2">
                    <div>
                        <label className="block text-xs font-medium text-gray-600 mb-1">
                            From Date
                        </label>
                        <input type="date"
                            value={
                                filterState.startDate
                            }
                            onChange={
                                (e) => setFilters({startDate: e.target.value})
                            }
                            className="px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"/>
                    </div>
                    <div>
                        <label className="block text-xs font-medium text-gray-600 mb-1">
                            To Date
                        </label>
                        <input type="date"
                            value={
                                filterState.endDate
                            }
                            onChange={
                                (e) => setFilters({endDate: e.target.value})
                            }
                            className="px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"/>
                    </div>
                </div>

                {/* Search Input */}
                <div className="relative flex-1">
                    <label className="block text-xs font-medium text-gray-600 mb-1">
                        Search Patients
                    </label>
                    <input type="text" placeholder="Search patients..."
                        value={
                            filterState.search
                        }
                        onChange={
                            (e) => setFilters({search: e.target.value})
                        }
                        className="w-full pl-10 pr-10 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"/>
                    <svg className="absolute left-3 bottom-2.5 h-5 w-5 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round"
                            strokeWidth={2}
                            d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"/>
                    </svg>
                    {
                    filterState.search && (
                        <button onClick={
                                () => setFilters({search: ""})
                            }
                            className="absolute right-3 bottom-2.5 text-gray-400 hover:text-gray-600">
                            <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round"
                                    strokeWidth={2}
                                    d="M6 18L18 6M6 6l12 12"/>
                            </svg>
                        </button>
                    )
                } </div>

                {/* Action Buttons */}
                <div className="flex items-end gap-2">
                    {
                    (filterState.startDate || filterState.endDate || filterState.search) && (
                        <button onClick={resetFilters}
                            className="px-4 py-2 text-sm font-medium text-gray-700 bg-gray-100 border border-gray-300 rounded-lg hover:bg-gray-200 transition-colors">
                            Clear Filters
                        </button>
                    )
                }
                    <Link href="/patients/duplicates"
                        className="flex items-center gap-2 px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors">
                        <DocumentDuplicateIcon className="w-5 h-5"/>
                        Duplicates
                    </Link>
                    <button onClick={
                            () => setIsCreateModalOpen(true)
                        }
                        className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors shadow-sm">
                        <PlusIcon className="w-5 h-5"/>
                        Create Patient
                    </button>
                </div>
            </div>

            {
            isLoading ? (
                <div className="flex justify-center items-center h-64">
                    <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
                </div>
            ) : (
                <Table data={patients}
                    columns={columns}
                    serverPagination={{
                        pageIndex,
                        pageCount,
                        onPageChange: (index) => setPageState({query: queryString, index})
                    }}/>
            )
        }

            {/* Create Modal */}
            <CreatePatientModal isOpen={isCreateModalOpen}
                onClose={
                    () => setIsCreateModalOpen(false)
                }/> {/* Edit Modal */}
            <EditPatientModal isOpen={isEditModalOpen}
                onClose={
                    () => {
                        setIsEditModalOpen(false);
                        setSelectedPatient(null);
                    }
                }
                patientId={
                    selectedPatient ?. id ?? null
                }
                onSuccess={
                    () => {
                        setIsEditModalOpen(false);
                        setSelectedPatient(null);
                    }
                }/> {/* View Modal */}
            {
            selectedPatientId && (
                <ViewPatientModal patientId={selectedPatientId}
                    onClose={
                        () => {
                            setSelectedPatientId(null);
                        }
                    }/>
            )
        }

            <AdmissionDetailsDrawer admissionId={viewingAdmissionId}
                isOpen={
                    viewingAdmissionId !== null
                }
                onClose={
                    () => setViewingAdmissionId(null)
                }/>

            {/* Delete Confirmation Modal */}
            <Modal isOpen={isDeleteModalOpen}
                onClose={
                    () => {
                        setIsDeleteModalOpen(false);
                        setSelectedPatient(null);
                    }
                }
                title="Delete Patient">
                <div className="space-y-4">
                    <p className="text-gray-600">
                        Are you sure you want to delete patient{" "}
                        <strong> {
                            selectedPatient ?. firstname
                        }
                            {
                            selectedPatient ?. lastname
                        } </strong>
                        ? This action cannot be undone.
                    </p>
                    <div className="flex justify-end gap-3">
                        <button onClick={
                                () => {
                                    setIsDeleteModalOpen(false);
                                    setSelectedPatient(null);
                                }
                            }
                            className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-md shadow-sm hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500">
                            Cancel
                        </button>
                        <button onClick={handleDeletePatient}
                            className="px-4 py-2 text-sm font-medium text-white bg-red-600 border border-transparent rounded-md shadow-sm hover:bg-red-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-red-500">
                            Delete
                        </button>
                    </div>
                </div>
            </Modal>
        </div>
    );
}
