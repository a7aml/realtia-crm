import type { PipelinePreview } from "../types";
import { sgd } from "./mock-data";

// Sample pipeline: 10 active deals (S$14.85M) in five stages, plus Won.
export const MOCK_PIPELINE: PipelinePreview = {
  activeDeals: 10,
  totalValue: sgd("14850000.00"),
  stages: [
    {
      stage: "NEW",
      count: 2,
      total: sgd("2100000.00"),
      deals: [
        {
          id: "d1",
          propertyTitle: "Park Nova #09-01",
          clientName: "Clara Wong",
          value: sgd("1250000.00"),
          nextStep: "Call on 25 Oct",
        },
        {
          id: "d2",
          propertyTitle: "One Pearl Bank #22-10",
          clientName: "Marcus Teo",
          value: sgd("850000.00"),
          nextStep: "Review profile",
        },
      ],
    },
    {
      stage: "VIEWING",
      count: 2,
      total: sgd("4900000.00"),
      deals: [
        {
          id: "d3",
          propertyTitle: "The Marq on Paterson Hill #14-02",
          clientName: "Michael Chen",
          value: sgd("2800000.00"),
          nextStep: "Viewing today, 10:30",
        },
        {
          id: "d4",
          propertyTitle: "Marina Bay Residences #31-05",
          clientName: "Denise Koh",
          value: sgd("2100000.00"),
          nextStep: "Viewing today, 14:00",
        },
      ],
    },
    {
      stage: "OFFER",
      count: 2,
      total: sgd("3600000.00"),
      deals: [
        {
          id: "d5",
          propertyTitle: "Amber Park #12-03",
          clientName: "Rachel Lim",
          value: sgd("1750000.00"),
          nextStep: "Offer S$1.72M submitted",
        },
        {
          id: "d6",
          propertyTitle: "Liv @ MB #08-02",
          clientName: "Kenneth Goh",
          value: sgd("1850000.00"),
          nextStep: "Waiting for owner",
        },
      ],
    },
    {
      stage: "NEGOTIATION",
      count: 2,
      total: sgd("2450000.00"),
      deals: [
        {
          id: "d7",
          propertyTitle: "Leedon Green #05-11",
          clientName: "Jonathan Woo",
          value: sgd("1650000.00"),
          nextStep: "Counter-offer S$1.68M",
        },
        {
          id: "d8",
          propertyTitle: "Kopar at Newton #07-04",
          clientName: "Amanda S.",
          value: sgd("800000.00"),
          nextStep: "Review terms",
        },
      ],
    },
    {
      stage: "CONTRACT",
      count: 2,
      total: sgd("1800000.00"),
      deals: [
        {
          id: "d9",
          propertyTitle: "Duo Residences #27-06",
          clientName: "Benson Yap",
          value: sgd("980000.00"),
          nextStep: "OTP due today",
        },
        {
          id: "d10",
          propertyTitle: "Boulevard 88 #16-02",
          clientName: "Li Wei",
          value: sgd("820000.00"),
          nextStep: "Stamp duty payment",
        },
      ],
    },
    {
      stage: "WON",
      count: 1,
      total: sgd("4200000.00"),
      deals: [
        {
          id: "d11",
          propertyTitle: "Wallich Residence #52-01",
          clientName: "Eric Henderson",
          value: sgd("4200000.00"),
          nextStep: "Commission S$84k",
        },
      ],
    },
  ],
};
