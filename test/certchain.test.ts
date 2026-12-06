/// <reference types="mocha" />

const { expect } = require("chai");
const { ethers } = require("hardhat");
const { loadFixture, time } = require("@nomicfoundation/hardhat-toolbox/network-helpers");

const Status = { NotFound: 0n, Valid: 1n, Revoked: 2n, Expired: 3n };

describe("CertChain", function () {
  async function deployFixture() {
    const [admin, academy, bootcamp, alice, bob, stranger] = await ethers.getSigners();
    const CertChain = await ethers.getContractFactory("CertChain");
    const cert = await CertChain.deploy(admin.address);
    await cert.addIssuer(academy.address, "Magic Lab Academy", "https://example.com");
    const ISSUER_ROLE = await cert.ISSUER_ROLE();
    return { cert, admin, academy, bootcamp, alice, bob, stranger, ISSUER_ROLE };
  }

  async function issuedFixture() {
    const f = await deployFixture();
    await f.cert
      .connect(f.academy)
      .issue(f.alice.address, "Alice Okafor", "2D Animation Fundamentals", "ipfs://cert1", 0);
    return f;
  }

  describe("Deployment", function () {
    it("sets name, symbol and admin", async function () {
      const { cert, admin } = await loadFixture(deployFixture);
      expect(await cert.name()).to.equal("CertChain Certificate");
      expect(await cert.symbol()).to.equal("CERT");
      expect(await cert.hasRole(await cert.DEFAULT_ADMIN_ROLE(), admin.address)).to.be.true;
    });

    it("rejects the zero address as admin", async function () {
      const CertChain = await ethers.getContractFactory("CertChain");
      await expect(CertChain.deploy(ethers.ZeroAddress)).to.be.revertedWithCustomError(
        CertChain,
        "InvalidAddress"
      );
    });

    it("supports ERC-721, ERC-5192 and AccessControl interfaces", async function () {
      const { cert } = await loadFixture(deployFixture);
      expect(await cert.supportsInterface("0x80ac58cd")).to.be.true; // ERC-721
      expect(await cert.supportsInterface("0xb45a3c0e")).to.be.true; // ERC-5192
      expect(await cert.supportsInterface("0x7965db0b")).to.be.true; // AccessControl
      expect(await cert.supportsInterface("0xffffffff")).to.be.false;
    });
  });

  describe("Issuer management", function () {
    it("lets the admin add an issuer and stores its details", async function () {
      const { cert, academy, ISSUER_ROLE } = await loadFixture(deployFixture);
      expect(await cert.hasRole(ISSUER_ROLE, academy.address)).to.be.true;
      const [name, website, active] = await cert.issuerInfo(academy.address);
      expect(name).to.equal("Magic Lab Academy");
      expect(website).to.equal("https://example.com");
      expect(active).to.be.true;
    });

    it("emits IssuerAdded", async function () {
      const { cert, bootcamp } = await loadFixture(deployFixture);
      await expect(cert.addIssuer(bootcamp.address, "Web3 Bootcamp", ""))
        .to.emit(cert, "IssuerAdded")
        .withArgs(bootcamp.address, "Web3 Bootcamp");
    });

    it("blocks non-admins from adding issuers", async function () {
      const { cert, stranger, bootcamp } = await loadFixture(deployFixture);
      await expect(cert.connect(stranger).addIssuer(bootcamp.address, "Fake", ""))
        .to.be.revertedWithCustomError(cert, "AccessControlUnauthorizedAccount");
    });

    it("rejects an empty name or zero address", async function () {
      const { cert, bootcamp } = await loadFixture(deployFixture);
      await expect(cert.addIssuer(bootcamp.address, "", "")).to.be.revertedWithCustomError(
        cert,
        "EmptyField"
      );
      await expect(cert.addIssuer(ethers.ZeroAddress, "X", "")).to.be.revertedWithCustomError(
        cert,
        "InvalidAddress"
      );
    });

    it("removes an issuer; it can no longer issue but old certificates stay valid", async function () {
      const { cert, academy, alice, bob } = await loadFixture(issuedFixture);
      await expect(cert.removeIssuer(academy.address))
        .to.emit(cert, "IssuerRemoved")
        .withArgs(academy.address);
      const [, , active] = await cert.issuerInfo(academy.address);
      expect(active).to.be.false;
      await expect(
        cert.connect(academy).issue(bob.address, "Bob", "Course", "", 0)
      ).to.be.revertedWithCustomError(cert, "AccessControlUnauthorizedAccount");
      expect(await cert.statusOf(1)).to.equal(Status.Valid);
      expect(await cert.ownerOf(1)).to.equal(alice.address);
    });
  });

  describe("Issuing", function () {
    it("mints a certificate with the right data", async function () {
      const { cert, academy, alice } = await loadFixture(issuedFixture);
      const c = await cert.getCertificate(1);
      expect(c.recipient).to.equal(alice.address);
      expect(c.issuer).to.equal(academy.address);
      expect(c.recipientName).to.equal("Alice Okafor");
      expect(c.title).to.equal("2D Animation Fundamentals");
      expect(c.metadataURI).to.equal("ipfs://cert1");
      expect(c.expiresAt).to.equal(0n);
      expect(c.revoked).to.be.false;
      expect(await cert.ownerOf(1)).to.equal(alice.address);
      expect(await cert.tokenURI(1)).to.equal("ipfs://cert1");
      expect(await cert.totalIssued()).to.equal(1n);
    });

    it("emits Locked and CertificateIssued", async function () {
      const { cert, academy, alice } = await loadFixture(deployFixture);
      const tx = cert.connect(academy).issue(alice.address, "Alice", "Course", "", 0);
      await expect(tx).to.emit(cert, "Locked").withArgs(1);
      await expect(tx)
        .to.emit(cert, "CertificateIssued")
        .withArgs(1, academy.address, alice.address, "Course");
    });

    it("tracks certificates by recipient and by issuer", async function () {
      const { cert, academy, alice, bob } = await loadFixture(issuedFixture);
      await cert.connect(academy).issue(bob.address, "Bob", "Course B", "", 0);
      await cert.connect(academy).issue(alice.address, "Alice Okafor", "Course C", "", 0);
      expect(await cert.certificatesOf(alice.address)).to.deep.equal([1n, 3n]);
      expect(await cert.certificatesOf(bob.address)).to.deep.equal([2n]);
      expect(await cert.certificatesIssuedBy(academy.address)).to.deep.equal([1n, 2n, 3n]);
    });

    it("blocks accounts without the issuer role", async function () {
      const { cert, stranger, alice } = await loadFixture(deployFixture);
      await expect(
        cert.connect(stranger).issue(alice.address, "Alice", "Fake", "", 0)
      ).to.be.revertedWithCustomError(cert, "AccessControlUnauthorizedAccount");
    });

    it("validates recipient, name, title and expiry", async function () {
      const { cert, academy, alice } = await loadFixture(deployFixture);
      const c = cert.connect(academy);
      await expect(c.issue(ethers.ZeroAddress, "A", "T", "", 0)).to.be.revertedWithCustomError(
        cert,
        "InvalidAddress"
      );
      await expect(c.issue(alice.address, "", "T", "", 0)).to.be.revertedWithCustomError(
        cert,
        "EmptyField"
      );
      await expect(c.issue(alice.address, "A", "", "", 0)).to.be.revertedWithCustomError(
        cert,
        "EmptyField"
      );
      const past = (await time.latest()) - 1;
      await expect(c.issue(alice.address, "A", "T", "", past)).to.be.revertedWithCustomError(
        cert,
        "InvalidExpiry"
      );
    });

    it("can issue to a contract address (no onERC721Received needed)", async function () {
      const { cert, academy } = await loadFixture(deployFixture);
      const target = await cert.getAddress(); // any contract
      await expect(cert.connect(academy).issue(target, "Org", "Course", "", 0)).to.not.be.reverted;
    });
  });

  describe("Batch issuing", function () {
    it("issues a cohort in one transaction", async function () {
      const { cert, academy, alice, bob, stranger } = await loadFixture(deployFixture);
      const tx = cert
        .connect(academy)
        .batchIssue(
          [alice.address, bob.address, stranger.address],
          ["Alice", "Bob", "Chidi"],
          ["Course", "Course", "Course"],
          ["", "", ""],
          0
        );
      await expect(tx).to.emit(cert, "CertificateIssued").withArgs(3, academy.address, stranger.address, "Course");
      expect(await cert.totalIssued()).to.equal(3n);
      expect(await cert.ownerOf(2)).to.equal(bob.address);
    });

    it("returns the first ID of the batch", async function () {
      const { cert, academy, alice, bob } = await loadFixture(issuedFixture);
      const firstId = await cert
        .connect(academy)
        .batchIssue.staticCall([alice.address, bob.address], ["A", "B"], ["T", "T"], ["", ""], 0);
      expect(firstId).to.equal(2n);
    });

    it("rejects mismatched arrays, empty batches and oversized batches", async function () {
      const { cert, academy, alice } = await loadFixture(deployFixture);
      const c = cert.connect(academy);
      await expect(
        c.batchIssue([alice.address], ["A", "B"], ["T"], [""], 0)
      ).to.be.revertedWithCustomError(cert, "LengthMismatch");
      await expect(c.batchIssue([], [], [], [], 0)).to.be.revertedWithCustomError(
        cert,
        "BatchTooLarge"
      );
      const n = 101;
      const addrs = Array(n).fill(alice.address);
      const strs = Array(n).fill("x");
      await expect(c.batchIssue(addrs, strs, strs, strs, 0)).to.be.revertedWithCustomError(
        cert,
        "BatchTooLarge"
      );
    });

    it("is all-or-nothing when one row is invalid", async function () {
      const { cert, academy, alice } = await loadFixture(deployFixture);
      await expect(
        cert
          .connect(academy)
          .batchIssue([alice.address, ethers.ZeroAddress], ["A", "B"], ["T", "T"], ["", ""], 0)
      ).to.be.revertedWithCustomError(cert, "InvalidAddress");
      expect(await cert.totalIssued()).to.equal(0n);
    });
  });

  describe("Soulbound behaviour", function () {
    it("reports every certificate as locked", async function () {
      const { cert } = await loadFixture(issuedFixture);
      expect(await cert.locked(1)).to.be.true;
    });

    it("reverts locked() for unknown tokens", async function () {
      const { cert } = await loadFixture(deployFixture);
      await expect(cert.locked(99)).to.be.revertedWithCustomError(cert, "ERC721NonexistentToken");
    });

    it("blocks transferFrom and safeTransferFrom", async function () {
      const { cert, alice, bob } = await loadFixture(issuedFixture);
      await expect(
        cert.connect(alice).transferFrom(alice.address, bob.address, 1)
      ).to.be.revertedWithCustomError(cert, "Soulbound");
      await expect(
        cert.connect(alice)["safeTransferFrom(address,address,uint256)"](alice.address, bob.address, 1)
      ).to.be.revertedWithCustomError(cert, "Soulbound");
    });

    it("blocks approvals", async function () {
      const { cert, alice, bob } = await loadFixture(issuedFixture);
      await expect(cert.connect(alice).approve(bob.address, 1)).to.be.revertedWithCustomError(
        cert,
        "Soulbound"
      );
      await expect(
        cert.connect(alice).setApprovalForAll(bob.address, true)
      ).to.be.revertedWithCustomError(cert, "Soulbound");
    });
  });

  describe("Revoking", function () {
    it("lets the original issuer revoke, keeping the record", async function () {
      const { cert, academy, alice } = await loadFixture(issuedFixture);
      await expect(cert.connect(academy).revoke(1, "Issued in error"))
        .to.emit(cert, "CertificateRevoked")
        .withArgs(1, academy.address, "Issued in error");
      const c = await cert.getCertificate(1);
      expect(c.revoked).to.be.true;
      expect(c.revokeReason).to.equal("Issued in error");
      expect(await cert.statusOf(1)).to.equal(Status.Revoked);
      expect(await cert.ownerOf(1)).to.equal(alice.address); // still visible, not burned
    });

    it("lets the admin revoke any certificate", async function () {
      const { cert, admin } = await loadFixture(issuedFixture);
      await expect(cert.connect(admin).revoke(1, "Fraud")).to.emit(cert, "CertificateRevoked");
    });

    it("blocks other issuers and strangers", async function () {
      const { cert, bootcamp, stranger } = await loadFixture(issuedFixture);
      await cert.addIssuer(bootcamp.address, "Other Bootcamp", "");
      await expect(cert.connect(bootcamp).revoke(1, "x")).to.be.revertedWithCustomError(
        cert,
        "NotAuthorizedToRevoke"
      );
      await expect(cert.connect(stranger).revoke(1, "x")).to.be.revertedWithCustomError(
        cert,
        "NotAuthorizedToRevoke"
      );
    });

    it("blocks a removed issuer from revoking", async function () {
      const { cert, academy } = await loadFixture(issuedFixture);
      await cert.removeIssuer(academy.address);
      await expect(cert.connect(academy).revoke(1, "x")).to.be.revertedWithCustomError(
        cert,
        "NotAuthorizedToRevoke"
      );
    });

    it("rejects double revocation and unknown IDs", async function () {
      const { cert, academy } = await loadFixture(issuedFixture);
      await cert.connect(academy).revoke(1, "x");
      await expect(cert.connect(academy).revoke(1, "y")).to.be.revertedWithCustomError(
        cert,
        "AlreadyRevoked"
      );
      await expect(cert.connect(academy).revoke(42, "y"))
        .to.be.revertedWithCustomError(cert, "NonexistentCertificate")
        .withArgs(42);
    });
  });

  describe("Verification", function () {
    it("returns Valid with full details and the issuer name", async function () {
      const { cert, alice } = await loadFixture(issuedFixture);
      const [status, c, issuerName] = await cert.verify(1);
      expect(status).to.equal(Status.Valid);
      expect(c.recipient).to.equal(alice.address);
      expect(issuerName).to.equal("Magic Lab Academy");
    });

    it("returns NotFound for unknown IDs without reverting", async function () {
      const { cert } = await loadFixture(deployFixture);
      const [status, c] = await cert.verify(999);
      expect(status).to.equal(Status.NotFound);
      expect(c.recipient).to.equal(ethers.ZeroAddress);
    });

    it("returns Expired once the expiry date passes", async function () {
      const { cert, academy, alice } = await loadFixture(deployFixture);
      const expiresAt = (await time.latest()) + 3600;
      await cert.connect(academy).issue(alice.address, "Alice", "First Aid", "", expiresAt);
      expect(await cert.statusOf(1)).to.equal(Status.Valid);
      await time.increaseTo(expiresAt);
      expect(await cert.statusOf(1)).to.equal(Status.Expired);
    });

    it("reports Revoked ahead of Expired", async function () {
      const { cert, academy, alice } = await loadFixture(deployFixture);
      const expiresAt = (await time.latest()) + 60;
      await cert.connect(academy).issue(alice.address, "Alice", "T", "", expiresAt);
      await cert.connect(academy).revoke(1, "x");
      await time.increaseTo(expiresAt + 1);
      expect(await cert.statusOf(1)).to.equal(Status.Revoked);
    });

    it("getCertificate reverts for unknown IDs", async function () {
      const { cert } = await loadFixture(deployFixture);
      await expect(cert.getCertificate(5))
        .to.be.revertedWithCustomError(cert, "NonexistentCertificate")
        .withArgs(5);
    });
  });
});
