// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {ERC721} from "@openzeppelin/contracts/token/ERC721/ERC721.sol";
import {AccessControl} from "@openzeppelin/contracts/access/AccessControl.sol";

/// @notice Minimal soulbound token interface (ERC-5192).
interface IERC5192 {
    event Locked(uint256 tokenId);
    event Unlocked(uint256 tokenId);

    function locked(uint256 tokenId) external view returns (bool);
}

/// @title CertChain
/// @notice Verifiable, non-transferable (soulbound) certificates issued on-chain
///         by approved institutions. Anyone can verify a certificate by its ID.
contract CertChain is ERC721, AccessControl, IERC5192 {
    // ───────────────────────── Roles & limits ─────────────────────────
    bytes32 public constant ISSUER_ROLE = keccak256("ISSUER_ROLE");
    uint256 public constant MAX_BATCH = 100;


   struct Certificate {
        address recipient;
        address issuer;
        string recipientName;
        string title; // course, programme or award name
        string metadataURI; // optional: IPFS link to a PDF or JSON metadata
        uint64 issuedAt;
        uint64 expiresAt; // 0 = never expires
        bool revoked;
        string revokeReason;
    }

    mapping(uint256 => Certificate) private _certs;

    constructor(address admin) ERC721("CertChain Certificate", "CERT") {
        _grantRole(DEFAULT_ADMIN_ROLE, admin);
    }

   
}